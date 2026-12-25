/**
 * Host half of the QMON bundle — AI-assisted quant trading monitor.
 *
 * Owns the monitoring state: a deterministic sample-data simulation engine
 * (five strategies, KPIs, a live-vs-backtest chart series, tiered alerts, a
 * staged agent-proposal queue, and an audit trail) that evolves on a timer
 * and answers operator actions. The browser panel reads state over the
 * GET /api/qmon-monitor.state route and drives actions over the
 * POST /api/qmon-monitor.rpc route, both registered on the connection
 * fetch channel. A read-only `qmon_status` tool exposes the same state to
 * the agent; approvals, edits, and halts stay user-only panel actions.
 *
 * Self-contained on purpose: a locally installed bundle is a linked package
 * and cannot resolve harness packages, so the Config is a hand-written
 * Standard Schema and the tool is a plain definition object.
 */

export const inject = ['connection', 'tools'];

// ---------------------------------------------------------------------------
// Config: minimal hand-written Standard Schema (tickMs, sampleData).
// ---------------------------------------------------------------------------

const CONFIG_DEFAULTS = { tickMs: 3000, sampleData: true };

export const Config = {
  '~standard': {
    version: 1,
    vendor: '@local/qmon-monitor',
    validate(input) {
      if (input === undefined || input === null) input = {};
      if (typeof input !== 'object' || Array.isArray(input)) {
        return { issues: [{ message: 'config must be an object', path: [] }] };
      }
      const issues = [];
      /** @type {Record<string, unknown>} */
      const value = {};

      let tickMs = input.tickMs;
      if (tickMs === undefined) tickMs = CONFIG_DEFAULTS.tickMs;
      if (typeof tickMs !== 'number' || !Number.isFinite(tickMs) || tickMs < 500 || tickMs > 60000) {
        issues.push({ message: 'tickMs must be a number of milliseconds between 500 and 60000', path: ['tickMs'] });
      }
      value.tickMs = tickMs;

      let sampleData = input.sampleData;
      if (sampleData === undefined) sampleData = CONFIG_DEFAULTS.sampleData;
      if (typeof sampleData !== 'boolean') {
        issues.push({ message: 'sampleData must be a boolean', path: ['sampleData'] });
      }
      value.sampleData = sampleData;

      if (issues.length > 0) return { issues };
      return { value };
    },
  },
};

// ---------------------------------------------------------------------------
// Deterministic pseudo-random generator (mulberry32) for the sample feed.
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function round(value, decimals) {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  // Normalize -0 to +0: JSON round-trips -0 as 0, which fails lossless
  // serialization checks (e.g. tool output validation).
  return rounded === 0 ? 0 : rounded;
}

function hhmm(date) {
  return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// ---------------------------------------------------------------------------
// Staged-proposal templates the (simulated) agent cycles through.
// ---------------------------------------------------------------------------

const PROPOSAL_TEMPLATES = [
  {
    instruction: 'Bring momentum risk down before the close without paying up.',
    outcome: 'Cut STRAT-C risk; net exposure ≤ 12%',
    constraints: 'Max 3 bps cost · no new venues · by 15:45',
    mayDo: 'Stage orders only · cannot send',
    lines: ['SELL 40% of STRAT-C book in 6 slices (VWAP)', 'SELL 120 contracts index hedge'],
    metrics: 'Net 18% → 11% · VaR 71% → 58%',
    cost: 'Est. cost 2.1 bps · confidence MED',
    capBps: 3,
  },
  {
    instruction: 'Trim carry exposure while funding is rich; keep the book delta-neutral.',
    outcome: 'Reduce STRAT-D carry; funding beta ≤ 0.4',
    constraints: 'Max 2.5 bps cost · no new venues · by 16:30',
    mayDo: 'Stage orders only · cannot send',
    lines: ['BUY BACK 25% of STRAT-D short leg (limit)', 'ROLL 40 contracts to the back strip'],
    metrics: 'Net 18% → 15% · VaR 71% → 64%',
    cost: 'Est. cost 1.6 bps · confidence HIGH',
    capBps: 2.5,
  },
  {
    instruction: 'Re-hedge the event book ahead of the print; size within limits.',
    outcome: 'Restore STRAT-E hedge ratio to 0.9; exposure ≤ 8%',
    constraints: 'Max 4 bps cost · venue list fixed · by 17:00',
    mayDo: 'Stage orders only · cannot send',
    lines: ['BUY 80 contracts index hedge (VWAP)', 'SELL 15% of STRAT-A long tail (limit)'],
    metrics: 'Net 18% → 16% · VaR 71% → 66%',
    cost: 'Est. cost 2.8 bps · confidence MED',
    capBps: 4,
  },
];

const CHART_POINTS = 48;

// ---------------------------------------------------------------------------
// The simulation engine. Pure state machine: snapshot(), tick(), act().
// ---------------------------------------------------------------------------

function createSimulation(config, log) {
  const rnd = mulberry32(0xc0ffee);
  const startedAt = new Date();

  /** @type {Array<{ id: string, kind: string, state: string, dayPnlPct: number|null, sigma: number|null, hlDays: number|null, expDays: number|null, limitUsePct: number }>} */
  const strategies = [
    { id: 'STRAT-A', kind: 'mean-rev', state: 'ACTIVE', dayPnlPct: 0.42, sigma: -0.1, hlDays: 41, expDays: 38, limitUsePct: 52 },
    { id: 'STRAT-B', kind: 'stat-arb', state: 'ACTIVE', dayPnlPct: 0.88, sigma: 0.3, hlDays: 22, expDays: 24, limitUsePct: 64 },
    { id: 'STRAT-C', kind: 'momentum', state: 'DRIFT', dayPnlPct: -0.31, sigma: -1.4, hlDays: 9, expDays: 20, limitUsePct: 87 },
    { id: 'STRAT-D', kind: 'carry', state: 'ACTIVE', dayPnlPct: 0.17, sigma: 0.0, hlDays: 60, expDays: 55, limitUsePct: 33 },
    { id: 'STRAT-E', kind: 'event', state: 'HALTED', dayPnlPct: null, sigma: null, hlDays: null, expDays: null, limitUsePct: 0 },
  ];

  const kpis = {
    dayPnlPct: 1.24,
    dayPlanPct: 0.9,
    netPct: 18,
    grossPct: 142,
    netLimitPct: 25,
    grossLimitPct: 180,
    varPct: 71,
    varTrend: 'up',
    varSince: '09:30',
    liveBtSigma: -0.4,
    slippageBps: 1.8,
    slippageThresholdBps: 3.0,
  };

  const halt = { strategy: false, desk: false, firm: false };

  // Chart series: expected-decay band plus the live path that breaches it.
  const chart = { points: [] };
  function seedChart() {
    chart.points = [];
    for (let i = 0; i < CHART_POINTS; i += 1) {
      const t = i / (CHART_POINTS - 1);
      const expected = 0.6 + t * 3.4;
      const half = 0.25 + t * 0.95;
      // The live path tracks expected until the last third, then drifts down
      // through the lower band (the breach the alert panel calls out).
      const drift = t < 0.62 ? 0 : -(((t - 0.62) / 0.38) ** 1.6) * 1.35;
      const live = expected + drift + Math.sin(i * 0.9) * 0.05 + (rnd() - 0.5) * 0.06;
      chart.points.push({ live: round(live, 3), expected: round(expected, 3), upper: round(expected + half, 3), lower: round(expected - half, 3) });
    }
  }
  seedChart();

  let proposalIndex = 0;
  const agent = {
    context: 'STRATEGIES › STRAT-C',
    instruction: PROPOSAL_TEMPLATES[0].instruction,
    outcome: PROPOSAL_TEMPLATES[0].outcome,
    constraints: PROPOSAL_TEMPLATES[0].constraints,
    mayDo: PROPOSAL_TEMPLATES[0].mayDo,
    intent: {
      status: 'STAGED',
      lines: [...PROPOSAL_TEMPLATES[0].lines],
      metrics: PROPOSAL_TEMPLATES[0].metrics,
      cost: PROPOSAL_TEMPLATES[0].cost,
      capBps: PROPOSAL_TEMPLATES[0].capBps,
    },
    stamps: [`OMS fills ${hhmm(startedAt)}`, `Risk run ${hhmm(startedAt)}`, 'Backtest v[N]'],
  };

  const alerts = [
    { tier: 'NEEDS YOU', count: 1, text: 'STRAT-C live Sharpe 1.4σ below band, limit use 87%' },
    { tier: 'WATCH', count: 2, text: 'Slippage trend · VaR creeping up' },
    { tier: 'DIGEST', count: 7, text: 'Collapsed until you open them' },
  ];

  const audit = [
    { time: hhmm(new Date(startedAt.getTime() - 120000)), text: 'Agent proposed 2 staged orders · model [id]' },
    { time: hhmm(new Date(startedAt.getTime() - 60000)), text: 'You edited cap 5 → 3 bps' },
    { time: hhmm(startedAt), text: 'Awaiting approval · nothing sent · undo n/a' },
  ];

  function pushAudit(text) {
    audit.push({ time: hhmm(new Date()), text });
    if (audit.length > 40) audit.splice(0, audit.length - 40);
  }

  function recomputeAlerts() {
    const violations = strategies.filter(
      (s) => s.state !== 'HALTED' && ((s.limitUsePct !== null && s.limitUsePct >= 85) || (s.sigma !== null && s.sigma <= -1.0) || (s.dayPnlPct !== null && s.dayPnlPct <= -0.25)),
    );
    const worst = violations[0];
    alerts[0] = violations.length > 0
      ? {
          tier: 'NEEDS YOU',
          count: violations.length,
          text: worst
            ? `${worst.id} live Sharpe ${Math.abs(worst.sigma ?? 0).toFixed(1)}σ below band, limit use ${Math.round(worst.limitUsePct ?? 0)}%`
            : 'Limits breached',
        }
      : { tier: 'NEEDS YOU', count: 0, text: 'All strategies inside bands' };
    const watch = [];
    if (kpis.slippageBps > 1.5) watch.push('Slippage trend');
    if (kpis.varPct > 68) watch.push('VaR creeping up');
    if (kpis.liveBtSigma < -0.3) watch.push('Live/bt gap widening');
    alerts[1] = watch.length > 0 ? { tier: 'WATCH', count: watch.length, text: watch.join(' · ') } : { tier: 'WATCH', count: 0, text: 'No watch items' };
  }

  function recomputeKpis() {
    const live = strategies.filter((s) => s.state !== 'HALTED' && s.dayPnlPct !== null);
    if (live.length > 0) {
      kpis.dayPnlPct = round(live.reduce((sum, s) => sum + s.dayPnlPct, 0) / live.length + 0.9, 2);
      kpis.liveBtSigma = round(live.reduce((sum, s) => sum + (s.sigma ?? 0), 0) / live.length, 1);
    }
  }

  function tick() {
    try {
      for (const s of strategies) {
        if (s.state === 'HALTED') continue;
        if (s.id === 'STRAT-C' && s.state === 'DRIFT') {
          // The drifting strategy keeps oscillating below its band.
          s.sigma = round(clamp(-1.4 + Math.sin(Date.now() / 9000) * 0.25 + (rnd() - 0.5) * 0.08, -2.2, -0.6), 1);
          s.dayPnlPct = round(clamp(s.dayPnlPct - 0.004 + (rnd() - 0.5) * 0.02, -1.5, 1.5), 2);
          s.limitUsePct = round(clamp(s.limitUsePct + (rnd() - 0.42) * 0.8, 40, 96), 0);
        } else {
          s.dayPnlPct = round(clamp((s.dayPnlPct ?? 0) + (rnd() - 0.5) * 0.05, -2.5, 2.5), 2);
          s.sigma = round(clamp((s.sigma ?? 0) + (rnd() - 0.5) * 0.1, -2.5, 2.5), 1);
          s.limitUsePct = round(clamp((s.limitUsePct ?? 0) + (rnd() - 0.45) * 0.9, 5, 96), 0);
        }
      }

      kpis.netPct = round(clamp(kpis.netPct + (rnd() - 0.5) * 0.6, 12, 24), 0);
      kpis.grossPct = round(clamp(kpis.grossPct + (rnd() - 0.5) * 2.4, 120, 165), 0);
      const prevVar = kpis.varPct;
      kpis.varPct = round(clamp(kpis.varPct + (rnd() - 0.46) * 1.4, 55, 88), 0);
      kpis.varTrend = kpis.varPct >= prevVar ? 'up' : 'down';
      kpis.slippageBps = round(clamp(kpis.slippageBps + (rnd() - 0.5) * 0.16, 0.8, 2.8), 1);
      recomputeKpis();

      // Advance the chart: shift the window and append one point. The band
      // keeps widening; a breached live path keeps drifting lower.
      const last = chart.points[chart.points.length - 1];
      const expected = last.expected + 3.4 / (CHART_POINTS - 1) / 6;
      const half = last.upper - last.expected + 0.004;
      const breached = last.live < last.lower;
      const live = clamp(last.live + (breached ? -0.05 : 0.02) + (rnd() - 0.5) * 0.09, expected - half - 1.6, expected + half + 0.4);
      chart.points.push({ live: round(live, 3), expected: round(expected, 3), upper: round(expected + half, 3), lower: round(expected - half, 3) });
      if (chart.points.length > CHART_POINTS) chart.points.shift();

      // Digest alerts accumulate slowly, like a real feed.
      if (rnd() < 0.12) {
        alerts[2] = { tier: 'DIGEST', count: alerts[2].count + 1, text: alerts[2].text };
      }
      recomputeAlerts();
    } catch (err) {
      log.error('qmon simulation tick failed: %s', err);
    }
  }

  function stageProposal() {
    const template = PROPOSAL_TEMPLATES[proposalIndex % PROPOSAL_TEMPLATES.length];
    proposalIndex += 1;
    const now = hhmm(new Date());
    agent.instruction = template.instruction;
    agent.outcome = template.outcome;
    agent.constraints = template.constraints;
    agent.mayDo = template.mayDo;
    agent.intent = {
      status: 'STAGED',
      lines: [...template.lines],
      metrics: template.metrics,
      cost: template.cost,
      capBps: template.capBps,
    };
    agent.stamps = [`OMS fills ${now}`, `Risk run ${now}`, 'Backtest v[N]'];
    pushAudit(`Agent proposed ${template.lines.length} staged orders · model [id]`);
  }

  /**
   * Apply one operator action. Returns { ok: true } on success or
   * { ok: false, error } with a user-facing reason.
   */
  function act(action, args) {
    const params = args !== null && typeof args === 'object' ? args : {};
    switch (action) {
      case 'approve': {
        if (halt.firm) return { ok: false, error: 'firm halt is in effect; resume before approving' };
        if (!agent.intent || agent.intent.status !== 'STAGED') return { ok: false, error: 'no staged proposal to approve' };
        agent.intent.status = 'SENT';
        const stratC = strategies.find((s) => s.id === 'STRAT-C');
        if (stratC && stratC.state !== 'HALTED') {
          stratC.limitUsePct = round(clamp((stratC.limitUsePct ?? 80) - 22, 10, 96), 0);
          stratC.sigma = round(clamp((stratC.sigma ?? -1) + 0.9, -2.5, 2.5), 1);
          if (stratC.state === 'DRIFT') stratC.state = 'ACTIVE';
        }
        agent.stamps = [...agent.stamps.slice(0, 2), `OMS ack ${hhmm(new Date())}`];
        pushAudit('Staged orders approved · sent to OMS · staged scope only');
        recomputeKpis();
        recomputeAlerts();
        return { ok: true };
      }
      case 'reject': {
        if (!agent.intent || agent.intent.status !== 'STAGED') return { ok: false, error: 'no staged proposal to reject' };
        agent.intent.status = 'REJECTED';
        pushAudit('Staged proposal rejected · no orders sent');
        return { ok: true };
      }
      case 'edit': {
        if (!agent.intent) return { ok: false, error: 'no staged proposal to edit' };
        const cap = typeof params.capBps === 'number' ? params.capBps : Number.NaN;
        if (!Number.isFinite(cap) || cap < 0.5 || cap > 10) return { ok: false, error: 'capBps must be a number between 0.5 and 10' };
        const previous = agent.intent.capBps;
        agent.intent.capBps = round(cap, 1);
        pushAudit(`You edited cap ${previous} → ${round(cap, 1)} bps`);
        return { ok: true };
      }
      case 'halt': {
        const scope = typeof params.scope === 'string' ? params.scope : '';
        if (scope === 'STRATEGY') {
          const target = strategies.find((s) => s.id === 'STRAT-C');
          if (!target || target.state === 'HALTED') return { ok: false, error: 'STRAT-C is already halted' };
          target.state = 'HALTED';
          halt.strategy = true;
          pushAudit('STRAT-C halted by operator · book frozen');
        } else if (scope === 'DESK') {
          const live = strategies.filter((s) => s.state !== 'HALTED');
          if (live.length === 0) return { ok: false, error: 'all strategies are already halted' };
          for (const s of live) s.state = 'HALTED';
          halt.desk = true;
          pushAudit('Desk halt · all strategies frozen');
        } else if (scope === 'FIRM') {
          if (halt.firm) return { ok: false, error: 'firm halt is already in effect' };
          halt.firm = true;
          for (const s of strategies) s.state = 'HALTED';
          pushAudit('FIRM HALT · trading suspended desk-wide');
        } else {
          return { ok: false, error: 'halt scope must be STRATEGY, DESK, or FIRM' };
        }
        recomputeAlerts();
        return { ok: true };
      }
      case 'resume': {
        if (!halt.firm && !halt.desk && !halt.strategy) return { ok: false, error: 'nothing is halted' };
        const wasFirm = halt.firm;
        halt.firm = false;
        halt.desk = false;
        halt.strategy = false;
        for (const s of strategies) {
          if (s.id === 'STRAT-E') continue; // the event book stays halted by design
          s.state = s.id === 'STRAT-C' ? 'DRIFT' : 'ACTIVE';
        }
        pushAudit(wasFirm ? 'Firm halt lifted · strategies resumed' : 'Halt lifted · strategies resumed');
        recomputeAlerts();
        return { ok: true };
      }
      case 'propose': {
        if (halt.firm) return { ok: false, error: 'firm halt is in effect; the agent cannot propose' };
        if (agent.intent && agent.intent.status === 'STAGED') return { ok: false, error: 'a proposal is already staged' };
        stageProposal();
        return { ok: true };
      }
      default:
        return { ok: false, error: `unknown action: ${String(action)}` };
    }
  }

  function snapshot() {
    return {
      version: 1,
      build: '1.0.1',
      now: new Date().toISOString(),
      session: { mode: 'LIVE · PROD', sampleData: config.sampleData === true },
      status: { mktMs: 8 + Math.round(rnd() * 10), oms: 'OK', broker: 'OK', agent: 'PROPOSE-ONLY' },
      kpis: { ...kpis },
      strategies: strategies.map((s) => ({ ...s })),
      chart: { points: chart.points.map((p) => ({ ...p })) },
      agent: {
        context: agent.context,
        instruction: agent.instruction,
        outcome: agent.outcome,
        constraints: agent.constraints,
        mayDo: agent.mayDo,
        intent: agent.intent ? { ...agent.intent, lines: [...agent.intent.lines] } : null,
        stamps: [...agent.stamps],
      },
      alerts: alerts.map((a) => ({ ...a })),
      audit: audit.map((a) => ({ ...a })),
      halt: { ...halt },
    };
  }

  return { snapshot, tick, act };
}

// ---------------------------------------------------------------------------
// Tool plumbing (self-contained: no harness-package imports).
// ---------------------------------------------------------------------------

const TOOL_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', description: 'Whether the call succeeded.' },
    error: { type: 'string', description: 'Error message when ok is false.' },
    state: { type: 'object', additionalProperties: true, description: 'Compact QMON monitoring snapshot.' },
  },
};

function makeStatusTool(sim) {
  return {
    name: 'qmon_status',
    description:
      'Read the QMON quant trading monitoring dashboard state: KPIs (day P&L, net/gross, VaR, live-vs-backtest sigma, slippage), the strategy state plane, tiered alerts, the audit trail, and any staged agent proposal. Read-only snapshot; approvals, edits, and halts are operator-only actions in the QMON panel.',
    parameters: { type: 'object', additionalProperties: true, properties: {}, required: [] },
    output: { schema: TOOL_OUTPUT_SCHEMA, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }] },
    execute: async () => {
      const full = sim.snapshot();
      return {
        ok: true,
        state: {
          build: '1.0.1',
          session: full.session,
          status: full.status,
          kpis: full.kpis,
          strategies: full.strategies,
          alerts: full.alerts,
          audit: full.audit.slice(-8),
          agent: {
            context: full.agent.context,
            instruction: full.agent.instruction,
            intent: full.agent.intent,
          },
          halt: full.halt,
        },
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Plugin entry.
// ---------------------------------------------------------------------------

export function apply(ctx, config) {
  const log = ctx.logger('qmon-monitor');
  const sim = createSimulation(config, log);

  // --- Browser panel routes: state read + action RPC. ----------------------
  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: '/api/qmon-monitor.state',
        methods: ['GET'],
        requestBody: 'buffered',
        fetch: async () =>
          Response.json(sim.snapshot(), { headers: { 'cache-control': 'no-store' } }),
      }),
    'qmon-monitor: state route',
  );

  ctx.effect(
    () =>
      ctx.connection.fetch.register({
        path: '/api/qmon-monitor.rpc',
        methods: ['POST'],
        requestBody: 'buffered',
        fetch: async (request) => {
          let payload;
          try {
            payload = await request.json();
          } catch {
            return Response.json({ ok: false, error: 'the request body must be JSON' }, { status: 400 });
          }
          const method = payload !== null && typeof payload === 'object' && typeof payload.method === 'string' ? payload.method : '';
          const args = payload !== null && typeof payload === 'object' && payload.args !== null && typeof payload.args === 'object' ? payload.args : {};
          try {
            const outcome = sim.act(method, args);
            if (!outcome.ok) {
              return Response.json({ ok: false, error: outcome.error }, { status: 400, headers: { 'cache-control': 'no-store' } });
            }
            return Response.json({ ok: true, state: sim.snapshot() }, { headers: { 'cache-control': 'no-store' } });
          } catch (err) {
            log.error('RPC "%s" failed: %s', method, err);
            return Response.json(
              { ok: false, error: 'an unexpected error occurred; see the DeepSeek Harness logs' },
              { status: 500, headers: { 'cache-control': 'no-store' } },
            );
          }
        },
      }),
    'qmon-monitor: rpc route',
  );

  // --- Simulation clock. ---------------------------------------------------
  ctx.effect(() => {
    const timer = setInterval(() => sim.tick(), config.tickMs);
    return () => clearInterval(timer);
  }, 'qmon-monitor: simulation tick');

  // --- Agent-facing read-only tool. ----------------------------------------
  ctx.effect(() => ctx.tools.register(makeStatusTool(sim)), 'qmon-monitor: status tool');

  log.info('QMON monitor active (tick %d ms, sample data %s)', config.tickMs, config.sampleData ? 'on' : 'off');
}
