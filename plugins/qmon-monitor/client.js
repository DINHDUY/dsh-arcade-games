// QMON — AI-assisted quant trading monitor, Client half.
//
// A left-nav entry (sidebar.panellist, order 18) plus a main-area panel page
// recreating the QMON terminal: status bar with halt controls, KPI cards,
// the deterministic strategy state plane, a live-vs-backtest chart, the
// agent proposal panel (approve / edit / reject), tiered alerts, and the
// audit trail. All state lives on the Host (index.js): the panel polls
// GET /api/qmon-monitor.state and drives actions through
// POST /api/qmon-monitor.rpc. Styling uses host theme tokens only, so the
// page follows light and dark themes like every other Harness panel.
window.__ModuleLoader__.load({
  id: '@local/qmon-monitor',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef } = React;

    const NS = 'qmon-monitor.panel';
    const PANEL_ID = 'qmon-monitor';
    const STATE_PATH = '/api/qmon-monitor.state';
    const RPC_PATH = '/api/qmon-monitor.rpc';
    const MONO = "ui-monospace, 'Cascadia Mono', 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

    // ------------------------------------------------------------------
    // Dashboard layout engine: a 12-column grid with fixed row units.
    // Panels can be dragged by their title strip and resized from any of
    // eight edge/corner handles; positions and sizes snap to grid cells
    // while dragging, overlaps push the lower panel down on drop, and the
    // committed layout persists in localStorage.
    // ------------------------------------------------------------------

    const GRID = { cols: 12, rowH: 8, margin: 10, minColSpan: 2, minRowSpan: 3, maxRows: 240 };
    const ROW_STEP = GRID.rowH + GRID.margin;
    const LAYOUT_KEY = 'qmon-monitor.layout.v1';
    const DEFAULT_LAYOUT = [
      { id: 'topbar', col: 0, row: 0, colSpan: 12, rowSpan: 4 },
      { id: 'kpis', col: 0, row: 4, colSpan: 12, rowSpan: 8 },
      { id: 'stateplane', col: 0, row: 12, colSpan: 7, rowSpan: 14 },
      { id: 'chart', col: 0, row: 26, colSpan: 7, rowSpan: 18 },
      { id: 'agent', col: 7, row: 12, colSpan: 5, rowSpan: 32 },
      { id: 'alerts', col: 0, row: 44, colSpan: 6, rowSpan: 10 },
      { id: 'audit', col: 6, row: 44, colSpan: 6, rowSpan: 10 },
    ];
    const PANEL_IDS = DEFAULT_LAYOUT.map((it) => it.id);

    function clampNum(value, min, max) {
      return Math.min(max, Math.max(min, value));
    }

    function loadLayout() {
      const fallback = () => DEFAULT_LAYOUT.map((it) => ({ ...it }));
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(LAYOUT_KEY) : null;
        if (!raw) return fallback();
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || parsed.length === 0) return fallback();
        const byId = new Map();
        for (const item of parsed) {
          if (item === null || typeof item !== 'object') continue;
          if (typeof item.id !== 'string' || !PANEL_IDS.includes(item.id)) continue;
          if (![item.col, item.row, item.colSpan, item.rowSpan].every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
          byId.set(item.id, item);
        }
        return DEFAULT_LAYOUT.map((def) => {
          const saved = byId.get(def.id);
          if (!saved) return { ...def };
          const colSpan = clampNum(Math.round(saved.colSpan), 1, GRID.cols);
          return {
            id: def.id,
            col: clampNum(Math.round(saved.col), 0, GRID.cols - colSpan),
            row: Math.max(0, Math.round(saved.row)),
            colSpan,
            rowSpan: Math.max(GRID.minRowSpan, Math.round(saved.rowSpan)),
          };
        });
      } catch {
        return fallback();
      }
    }

    function saveLayout(layout) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
      } catch {
        // Storage unavailable (private mode, quota): the layout stays session-only.
      }
    }

    function itemsOverlap(a, b) {
      return a.col < b.col + b.colSpan && b.col < a.col + a.colSpan && a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan;
    }

    // Keep the moved panel fixed at its drop position: panels it overlaps
    // go directly below it, then remaining overlaps among the other panels
    // are pushed down pairwise until the layout is stable. Rows only ever
    // grow, so this terminates.
    function resolveCollisions(items, movedId) {
      const moved = items.find((it) => it.id === movedId);
      if (!moved) return;
      const cap = (items.length + 1) * 40 + 64;
      for (let i = 0; i < cap; i += 1) {
        const hitMoved = items.find((other) => other.id !== movedId && itemsOverlap(other, moved));
        if (hitMoved) {
          hitMoved.row = moved.row + moved.rowSpan;
          continue;
        }
        let pair = null;
        for (let a = 0; a < items.length && pair === null; a += 1) {
          if (items[a].id === movedId) continue;
          for (let b = a + 1; b < items.length; b += 1) {
            if (items[b].id === movedId) continue;
            if (itemsOverlap(items[a], items[b])) {
              pair = [items[a], items[b]];
              break;
            }
          }
        }
        if (pair === null) return;
        const lower = pair[0].row >= pair[1].row ? pair[0] : pair[1];
        const upper = lower === pair[0] ? pair[1] : pair[0];
        lower.row = upper.row + upper.rowSpan;
      }
    }

    // Grid-space delta from the pointer drag of one panel.
    function computeDragNext(d, dx, dy, colW) {
      const dCols = Math.round(dx / (colW + GRID.margin));
      const dRows = Math.round(dy / ROW_STEP);
      const s = d.startItem;
      if (d.mode === 'move') {
        return {
          col: clampNum(s.col + dCols, 0, GRID.cols - s.colSpan),
          row: Math.max(0, s.row + dRows),
          colSpan: s.colSpan,
          rowSpan: s.rowSpan,
        };
      }
      let col = s.col;
      let row = s.row;
      let colSpan = s.colSpan;
      let rowSpan = s.rowSpan;
      const dir = d.dir || '';
      if (dir.includes('e')) colSpan = clampNum(s.colSpan + dCols, GRID.minColSpan, GRID.cols - s.col);
      if (dir.includes('w')) {
        const newCol = clampNum(s.col + dCols, 0, s.col + s.colSpan - GRID.minColSpan);
        colSpan += s.col - newCol;
        col = newCol;
      }
      if (dir.includes('s')) rowSpan = clampNum(s.rowSpan + dRows, GRID.minRowSpan, GRID.maxRows - s.row);
      if (dir.includes('n')) {
        const newRow = clampNum(s.row + dRows, 0, s.row + s.rowSpan - GRID.minRowSpan);
        rowSpan += s.row - newRow;
        row = newRow;
      }
      return { col, row, colSpan, rowSpan };
    }

    const RESIZE_HANDLES = [
      { dir: 'n', style: { top: 0, left: 10, right: 10, height: 5, cursor: 'ns-resize' } },
      { dir: 's', style: { bottom: 0, left: 10, right: 10, height: 5, cursor: 'ns-resize' } },
      { dir: 'w', style: { left: 0, top: 10, bottom: 10, width: 5, cursor: 'ew-resize' } },
      { dir: 'e', style: { right: 0, top: 10, bottom: 10, width: 5, cursor: 'ew-resize' } },
      { dir: 'nw', style: { left: 0, top: 0, width: 12, height: 12, cursor: 'nwse-resize' } },
      { dir: 'ne', style: { right: 0, top: 0, width: 12, height: 12, cursor: 'nesw-resize' } },
      { dir: 'sw', style: { left: 0, bottom: 0, width: 12, height: 12, cursor: 'nesw-resize' } },
      { dir: 'se', style: { right: 0, bottom: 0, width: 12, height: 12, cursor: 'nwse-resize' } },
    ];

    // ------------------------------------------------------------------
    // Locale dictionaries (en + zh; the locale package falls back to en).
    // ------------------------------------------------------------------

    const DICTS = {
      en: {
        'panel.label': 'QMON',
        liveProd: 'LIVE · PROD',
        mktData: 'MKT DATA',
        oms: 'OMS',
        broker: 'BROKER',
        agent: 'AGENT',
        proposeOnly: 'PROPOSE-ONLY',
        sampleData: 'SAMPLE DATA',
        haltScope: 'HALT SCOPE',
        haltStrategy: 'STRATEGY',
        haltDesk: 'DESK',
        haltFirm: 'FIRM HALT',
        resume: 'RESUME',
        dayPnl: 'DAY P&L',
        vsPlan: 'vs plan {v}',
        netGross: 'NET / GROSS',
        limitLine: 'limit {v}',
        var99: 'VAR 99% 1D',
        ofLimit: '{v} of limit',
        trendSince: 'trend {dir} since {time}',
        trendUp: 'up',
        trendDown: 'down',
        liveVsBt: 'LIVE VS BACKTEST',
        sharpeGap: 'portfolio Sharpe gap',
        slippage: 'SLIPPAGE VS MODEL',
        threshold: 'threshold {v} bps',
        statePlane: 'STATE PLANE',
        deterministic: 'DETERMINISTIC, NO AI TEXT',
        colStrategy: 'STRATEGY',
        colState: 'STATE',
        colDayPnl: 'DAY P&L',
        colLiveVsBt: 'LIVE VS BT',
        colDecay: 'DECAY HL / EXP',
        colLimitUse: 'LIMIT USE',
        stateActive: 'ACTIVE',
        stateDrift: 'DRIFT',
        stateHalted: 'HALTED',
        liveBtTitle: 'LIVE VS BACKTEST EXPECTATION',
        legendLive: 'live',
        legendBt: 'backtest path',
        legendBand: 'expected-decay band',
        legendBreach: 'breach',
        agentContext: 'CONTEXT',
        tabObserve: 'OBSERVE',
        tabPropose: 'PROPOSE',
        tabConfirm: 'CONFIRM',
        tabAuto: 'AUTO',
        observeNote: 'The agent watches the book and raises alerts only; nothing is staged.',
        confirmNote: 'Proposals are staged for your explicit confirmation before anything is sent.',
        autoNote: 'Auto-propose is disabled while the agent runs in PROPOSE-ONLY mode.',
        outcome: 'OUTCOME',
        constraints: 'CONSTRAINTS',
        mayDo: 'MAY DO',
        intentPreview: 'INTENT PREVIEW',
        statusStaged: 'STAGED',
        statusSent: 'SENT',
        statusRejected: 'REJECTED',
        approveStaged: 'APPROVE STAGED',
        edit: 'EDIT',
        reject: 'REJECT',
        stageNew: 'STAGE NEW PROPOSAL',
        save: 'SAVE',
        cancel: 'CANCEL',
        costCap: 'Max cost (bps)',
        alerts: 'ALERTS',
        tiered: 'TIERED',
        needsYou: 'NEEDS YOU',
        watch: 'WATCH',
        digest: 'DIGEST',
        audit: 'ACTION RECEIPT',
        auditTrail: 'AUDIT TRAIL',
        loading: 'Loading monitoring state…',
        loadFailed: 'Cannot reach the QMON host: {error}',
        actionFailed: 'Action failed: {error}',
        ok: 'OK',
        resetLayout: 'RESET LAYOUT',
        kpiTitle: 'KEY METRICS',
      },
      zh: {
        'panel.label': 'QMON',
        liveProd: '实盘 · 生产',
        mktData: '行情数据',
        oms: 'OMS',
        broker: '券商',
        agent: '代理',
        proposeOnly: '仅提案',
        sampleData: '示例数据',
        haltScope: '熔断范围',
        haltStrategy: '策略',
        haltDesk: '交易台',
        haltFirm: '全公司熔断',
        resume: '恢复',
        dayPnl: '当日盈亏',
        vsPlan: '较计划 {v}',
        netGross: '净 / 毛敞口',
        limitLine: '限额 {v}',
        var99: 'VaR 99% 单日',
        ofLimit: '限额的 {v}',
        trendSince: '趋势{dir}，自 {time}',
        trendUp: '上行',
        trendDown: '下行',
        liveVsBt: '实盘 vs 回测',
        sharpeGap: '组合夏普差距',
        slippage: '滑点 vs 模型',
        threshold: '阈值 {v} bps',
        statePlane: '状态平面',
        deterministic: '确定性 · 无 AI 文本',
        colStrategy: '策略',
        colState: '状态',
        colDayPnl: '当日盈亏',
        colLiveVsBt: '实盘 vs 回测',
        colDecay: '衰减 半衰期 / 预期',
        colLimitUse: '限额使用',
        stateActive: '运行中',
        stateDrift: '漂移',
        stateHalted: '已熔断',
        liveBtTitle: '实盘 vs 回测预期',
        legendLive: '实盘',
        legendBt: '回测路径',
        legendBand: '预期衰减带',
        legendBreach: '越界',
        agentContext: '上下文',
        tabObserve: '观察',
        tabPropose: '提案',
        tabConfirm: '确认',
        tabAuto: '自动',
        observeNote: '代理只监控账簿并产生告警；不会暂存任何内容。',
        confirmNote: '提案会暂存，须经你明确确认后才会发送。',
        autoNote: '代理处于“仅提案”模式时，自动提案已禁用。',
        outcome: '结果',
        constraints: '约束',
        mayDo: '可以做',
        intentPreview: '意图预览',
        statusStaged: '已暂存',
        statusSent: '已发送',
        statusRejected: '已拒绝',
        approveStaged: '批准暂存订单',
        edit: '编辑',
        reject: '拒绝',
        stageNew: '暂存新提案',
        save: '保存',
        cancel: '取消',
        costCap: '最大成本 (bps)',
        alerts: '告警',
        tiered: '分层',
        needsYou: '需要你',
        watch: '关注',
        digest: '摘要',
        audit: '操作回执',
        auditTrail: '审计轨迹',
        loading: '正在加载监控状态…',
        loadFailed: '无法连接 QMON 主机：{error}',
        actionFailed: '操作失败：{error}',
        ok: '正常',
        resetLayout: '重置布局',
        kpiTitle: '关键指标',
      },
    };

    let T = (key) => key;

    // ------------------------------------------------------------------
    // Formatting helpers.
    // ------------------------------------------------------------------

    function fmtPct(value, decimals) {
      if (value === null || value === undefined) return '—';
      const sign = value > 0 ? '+' : value < 0 ? '−' : '';
      return `${sign}${Math.abs(value).toFixed(decimals === undefined ? 2 : decimals)}%`;
    }

    function fmtSigma(value) {
      if (value === null || value === undefined) return '—';
      const sign = value > 0 ? '+' : value < 0 ? '−' : '';
      return `${sign}${Math.abs(value).toFixed(1)}σ`;
    }

    function fmtBps(value) {
      if (value === null || value === undefined) return '—';
      const sign = value > 0 ? '+' : value < 0 ? '−' : '';
      return `${sign}${Math.abs(value).toFixed(1)} bps`;
    }

    function toneForPnl(value) {
      if (value === null || value === undefined) return 'var(--dsw-alias-label-secondary)';
      if (value > 0.001) return 'var(--dsw-alias-state-success-primary)';
      if (value < -0.001) return 'var(--dsw-alias-state-error-primary)';
      return 'var(--dsw-alias-label-secondary)';
    }

    // ------------------------------------------------------------------
    // Small shared pieces.
    // ------------------------------------------------------------------

    function SectionBadge(props) {
      return h(
        'span',
        {
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 20,
            height: 20,
            borderRadius: 4,
            background: 'var(--dsw-alias-brand-primary)',
            color: 'var(--dsw-alias-bg-base)',
            font: `700 11px ${MONO}`,
            flexShrink: 0,
          },
        },
        props.n,
      );
    }

    function GripIcon() {
      const dots = [];
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          dots.push(h('circle', { key: `g${row}${col}`, cx: 1.5 + col * 5, cy: 2.5 + row * 4.5, r: 1.3, fill: 'currentColor' }));
        }
      }
      return h(
        'svg',
        { width: 8, height: 14, viewBox: '0 0 8 14', 'aria-hidden': true, style: { display: 'block', opacity: 0.75, flexShrink: 0 } },
        dots,
      );
    }

    function PanelTitle(props) {
      const draggable = typeof props.onPointerDown === 'function';
      return h(
        'div',
        {
          onPointerDown: props.onPointerDown,
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
            font: `600 11px ${MONO}`,
            letterSpacing: '0.08em',
            color: 'var(--dsw-alias-label-secondary)',
            textTransform: 'uppercase',
            cursor: draggable ? 'grab' : 'default',
            userSelect: 'none',
            touchAction: draggable ? 'none' : 'auto',
            flexShrink: 0,
          },
        },
        draggable ? h(GripIcon) : null,
        h(SectionBadge, { n: props.n }),
        h('span', null, props.children),
      );
    }

    function Card(props) {
      return h(
        'div',
        {
          style: {
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: 8,
            overflow: 'hidden',
            minWidth: 0,
            ...(props.style || {}),
          },
        },
        props.children,
      );
    }

    function Chip(props) {
      const tone = props.tone || 'var(--dsw-alias-label-secondary)';
      return h(
        'span',
        {
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '3px 8px',
            borderRadius: 4,
            border: `1px solid ${props.solid ? 'transparent' : tone}`,
            background: props.solid ? tone : 'transparent',
            color: props.solid ? 'var(--dsw-alias-bg-base)' : tone,
            font: `600 10px ${MONO}`,
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
          },
        },
        props.children,
      );
    }

    function Button(props) {
      const tone = props.tone || 'var(--dsw-alias-label-secondary)';
      const solid = props.solid === true;
      const [hover, setHover] = useState(false);
      return h(
        'button',
        {
          type: 'button',
          disabled: props.disabled === true,
          onPointerDown: (event) => event.stopPropagation(),
          onClick: props.onClick,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          style: {
            appearance: 'none',
            border: `1px solid ${tone}`,
            borderRadius: 6,
            background: solid ? tone : hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
            color: solid ? 'var(--dsw-alias-bg-base)' : tone,
            font: `700 11px ${MONO}`,
            letterSpacing: '0.06em',
            padding: '7px 14px',
            cursor: props.disabled ? 'default' : 'pointer',
            opacity: props.disabled ? 0.45 : 1,
            whiteSpace: 'nowrap',
          },
        },
        props.children,
      );
    }

    // ------------------------------------------------------------------
    // Sidebar icon: a cyan pulse over candlesticks on a dark tile.
    // ------------------------------------------------------------------

    function QmonIcon(props) {
      const size = props && props.size ? props.size : 24;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 64 64',
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', { x: 2, y: 2, width: 60, height: 60, rx: 10, fill: '#0b1020', stroke: 'rgba(64, 224, 255, 0.45)', strokeWidth: 2 }),
        h('rect', { x: 12, y: 30, width: 6, height: 18, fill: '#28c050' }),
        h('rect', { x: 24, y: 22, width: 6, height: 16, fill: '#ff5566' }),
        h('rect', { x: 36, y: 26, width: 6, height: 20, fill: '#28c050' }),
        h('rect', { x: 48, y: 18, width: 6, height: 14, fill: '#40e0ff' }),
        h('path', { d: 'M10 44 L20 36 L30 40 L40 28 L54 20', fill: 'none', stroke: '#40e0ff', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round', opacity: 0.9 }),
        h('circle', { cx: 54, cy: 20, r: 3, fill: '#40e0ff' }),
      );
    }

    // ------------------------------------------------------------------
    // Top status bar.
    // ------------------------------------------------------------------

    function TopBar(props) {
      const t = props.t;
      const snap = props.snap;
      const status = snap.status;
      const halt = snap.halt;
      const anyHalted = halt.firm || halt.desk || halt.strategy;
      return h(
        'div',
        {
          onPointerDown: props.dragHandle,
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '10px 12px',
            background: 'var(--dsw-alias-bg-layer-1)',
            border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: 8,
            height: '100%',
            boxSizing: 'border-box',
            overflowY: 'auto',
            cursor: 'grab',
            userSelect: 'none',
            touchAction: 'none',
          },
        },
        h(GripIcon),
        h(SectionBadge, { n: 1 }),
        h(
          'span',
          { style: { font: `800 15px ${MONO}`, letterSpacing: '0.12em', color: 'var(--dsw-alias-brand-primary)' } },
          'QMON',
        ),
        h(Chip, { tone: 'var(--dsw-alias-brand-primary)', solid: true }, t('liveProd')),
        h(Chip, null, `${t('mktData')} ● ${status.mktMs} ms`),
        h(Chip, null, `${t('oms')} ● ${t('ok')}`),
        h(Chip, null, `${t('broker')} ● ${t('ok')}`),
        h(Chip, { tone: 'var(--dsw-alias-state-warn-primary)' }, `${t('agent')} ● ${t('proposeOnly')}`),
        snap.session.sampleData ? h(Chip, { tone: 'var(--dsw-alias-state-warn-primary)' }, t('sampleData')) : null,
        h(
          'span',
          { style: { marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h(Button, { onClick: props.onResetLayout }, t('resetLayout')),
          h('span', { style: { font: `600 10px ${MONO}`, letterSpacing: '0.08em', color: 'var(--dsw-alias-label-secondary)' } }, t('haltScope')),
          anyHalted
            ? h(Button, { tone: 'var(--dsw-alias-state-success-primary)', onClick: () => props.onAction('resume') }, t('resume'))
            : null,
          h(Button, { tone: 'var(--dsw-alias-state-error-primary)', disabled: halt.strategy || halt.desk || halt.firm, onClick: () => props.onAction('halt', { scope: 'STRATEGY' }) }, t('haltStrategy')),
          h(Button, { tone: 'var(--dsw-alias-state-error-primary)', disabled: halt.desk || halt.firm, onClick: () => props.onAction('halt', { scope: 'DESK' }) }, t('haltDesk')),
          h(Button, { tone: 'var(--dsw-alias-state-error-primary)', solid: true, disabled: halt.firm, onClick: () => props.onAction('halt', { scope: 'FIRM' }) }, t('haltFirm')),
        ),
      );
    }

    // ------------------------------------------------------------------
    // KPI cards.
    // ------------------------------------------------------------------

    function KpiCard(props) {
      return h(
        'div',
        {
          style: {
            background: 'var(--dsw-alias-bg-layer-2)',
            border: '1px solid var(--dsw-alias-border-l1)',
            borderRadius: 8,
            padding: '10px 14px',
            minWidth: 0,
          },
        },
        h(
          'div',
          { style: { font: `600 10px ${MONO}`, letterSpacing: '0.1em', color: 'var(--dsw-alias-label-secondary)', textTransform: 'uppercase' } },
          props.label,
        ),
        h(
          'div',
          { style: { font: `800 22px ${MONO}`, color: props.valueTone || 'var(--dsw-alias-label-primary)', marginTop: 4, whiteSpace: 'nowrap' } },
          props.value,
        ),
        props.sub
          ? h(
              'div',
              { style: { font: `400 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)', marginTop: 4 } },
              props.sub,
            )
          : null,
      );
    }

    function KpiRow(props) {
      const t = props.t;
      const k = props.snap.kpis;
      return h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 } },
        h(KpiCard, {
          label: t('dayPnl'),
          value: `${k.dayPnlPct > 0 ? '▲ ' : k.dayPnlPct < 0 ? '▼ ' : ''}${fmtPct(k.dayPnlPct)}`,
          valueTone: toneForPnl(k.dayPnlPct),
          sub: t('vsPlan', { v: fmtPct(k.dayPlanPct) }),
        }),
        h(KpiCard, {
          label: t('netGross'),
          value: `${Math.round(k.netPct)}% / ${Math.round(k.grossPct)}%`,
          sub: t('limitLine', { v: `${k.netLimitPct}% / ${k.grossLimitPct}%` }),
        }),
        h(KpiCard, {
          label: t('var99'),
          value: t('ofLimit', { v: `${Math.round(k.varPct)}%` }),
          valueTone: k.varPct >= 70 ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-primary)',
          sub: t('trendSince', { dir: k.varTrend === 'up' ? `▲ ${t('trendUp')}` : `▼ ${t('trendDown')}`, time: k.varSince }),
        }),
        h(KpiCard, {
          label: t('liveVsBt'),
          value: `${k.liveBtSigma < 0 ? '▼ ' : '▲ '}${fmtSigma(k.liveBtSigma)}`,
          valueTone: toneForPnl(k.liveBtSigma),
          sub: t('sharpeGap'),
        }),
        h(KpiCard, {
          label: t('slippage'),
          value: fmtBps(k.slippageBps),
          valueTone: k.slippageBps >= 2 ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-primary)',
          sub: t('threshold', { v: k.slippageThresholdBps.toFixed(1) }),
        }),
      );
    }

    function KpiPanel(props) {
      const t = props.t;
      return h(
        Card,
        { style: { height: '100%', display: 'flex', flexDirection: 'column' } },
        h(PanelTitle, { n: 2, onPointerDown: props.dragHandle }, t('kpiTitle')),
        h(
          'div',
          { style: { flex: 1, minHeight: 0, overflowY: 'auto', padding: 10 } },
          h(KpiRow, { t, snap: props.snap }),
        ),
      );
    }

    // ------------------------------------------------------------------
    // State plane table.
    // ------------------------------------------------------------------

    function StateDot(props) {
      const s = props.state;
      if (s === 'ACTIVE') {
        return h('span', { style: { color: 'var(--dsw-alias-state-success-primary)' } }, '● ');
      }
      if (s === 'DRIFT') {
        return h('span', { style: { color: 'var(--dsw-alias-state-warn-primary)' } }, '⚠ ');
      }
      return h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, '■ ');
    }

    function LimitBar(props) {
      const pct = Math.round(props.pct);
      const tone = pct >= 90 ? 'var(--dsw-alias-state-error-primary)' : pct >= 75 ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-brand-primary)';
      return h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 8 } },
        h(
          'div',
          { style: { flex: 1, maxWidth: 90, height: 6, borderRadius: 3, background: 'var(--dsw-alias-bg-layer-2)', overflow: 'hidden' } },
          h('div', { style: { width: `${clampPct(pct)}%`, height: '100%', borderRadius: 3, background: tone } }),
        ),
        h('span', { style: { font: `600 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)' } }, `${pct}%`),
      );
    }

    function clampPct(value) {
      return Math.max(0, Math.min(100, value));
    }

    function StatePlane(props) {
      const t = props.t;
      const strategies = props.snap.strategies;
      const header = (label) =>
        h(
          'div',
          { style: { font: `600 10px ${MONO}`, letterSpacing: '0.08em', color: 'var(--dsw-alias-label-secondary)', padding: '6px 12px', textTransform: 'uppercase' } },
          label,
        );
      const cell = (children, align) =>
        h(
          'div',
          { style: { font: `500 12px ${MONO}`, color: 'var(--dsw-alias-label-primary)', padding: '7px 12px', textAlign: align || 'left', whiteSpace: 'nowrap' } },
          children,
        );
      const rowStyle = (focused) => ({
        display: 'grid',
        gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr 1.2fr',
        alignItems: 'center',
        borderTop: '1px solid var(--dsw-alias-border-l1)',
        background: focused ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
        outline: focused ? '1px solid var(--dsw-alias-state-warn-primary)' : 'none',
        outlineOffset: -1,
      });
      return h(
        Card,
        { style: { height: '100%', display: 'flex', flexDirection: 'column' } },
        h(PanelTitle, { n: 3, onPointerDown: props.dragHandle }, `${t('statePlane')} · ${t('deterministic')}`),
        h(
          'div',
          { style: { flex: 1, minHeight: 0, overflow: 'auto' } },
          h(
            'div',
            { style: { display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr 1fr 1fr 1.2fr', alignItems: 'center' } },
            header(t('colStrategy')),
            header(t('colState')),
            header(t('colDayPnl')),
            header(t('colLiveVsBt')),
            header(t('colDecay')),
            header(t('colLimitUse')),
          ),
          strategies.map((s) =>
            h(
              'div',
              { key: s.id, style: rowStyle(s.id === 'STRAT-C') },
              cell(
                h(
                  'span',
                  { style: { color: s.id === 'STRAT-C' ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-primary)', fontWeight: s.id === 'STRAT-C' ? 700 : 500 } },
                  `${s.id} ${s.kind}`,
                ),
              ),
              cell(h('span', null, h(StateDot, { state: s.state }), stateLabel(t, s.state))),
              cell(h('span', { style: { color: toneForPnl(s.dayPnlPct) } }, s.dayPnlPct === null ? '—' : `${s.dayPnlPct > 0 ? '▲ ' : s.dayPnlPct < 0 ? '▼ ' : ''}${fmtPct(s.dayPnlPct)}`)),
              cell(h('span', { style: { color: toneForPnl(s.sigma) } }, fmtSigma(s.sigma))),
              cell(s.hlDays === null ? '—' : `${s.hlDays}d / ${s.expDays}d`, 'left'),
              cell(h(LimitBar, { pct: s.limitUsePct })),
            ),
          ),
        ),
      );
    }

    function stateLabel(t, state) {
      if (state === 'ACTIVE') return t('stateActive');
      if (state === 'DRIFT') return t('stateDrift');
      return t('stateHalted');
    }

    // ------------------------------------------------------------------
    // Live vs backtest chart.
    // ------------------------------------------------------------------

    function LiveBtChart(props) {
      const t = props.t;
      const points = props.snap.chart.points;
      const W = 660;
      const H = 210;
      const PAD = 10;
      let min = Infinity;
      let max = -Infinity;
      for (const p of points) {
        min = Math.min(min, p.lower, p.live);
        max = Math.max(max, p.upper, p.live);
      }
      if (!Number.isFinite(min) || !Number.isFinite(max)) min = 0;
      if (!Number.isFinite(max) || max === min) max = min + 1;
      const x = (i) => PAD + (i / Math.max(1, points.length - 1)) * (W - 2 * PAD);
      const y = (v) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD);
      const toPoints = (pick) => points.map((p, i) => `${x(i).toFixed(1)},${y(pick(p)).toFixed(1)}`).join(' ');
      const bandPoints =
        points.map((p, i) => `${x(i).toFixed(1)},${y(p.upper).toFixed(1)}`).join(' ') +
        ' ' +
        points
          .map((p, i) => `${x(points.length - 1 - i).toFixed(1)},${y(p.lower).toFixed(1)}`)
          .join(' ');
      const last = points[points.length - 1];
      const breached = last !== undefined && last.live < last.lower;
      const legendItem = (color, dashed, label) =>
        h(
          'span',
          { style: { display: 'inline-flex', alignItems: 'center', gap: 6, font: `500 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)' } },
          h('span', {
            style: {
              display: 'inline-block',
              width: 18,
              height: 0,
              borderTop: `2px ${dashed ? 'dashed' : 'solid'} ${color}`,
            },
          }),
          label,
        );
      return h(
        Card,
        { style: { height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' } },
        h(PanelTitle, { n: 4, onPointerDown: props.dragHandle }, `STRAT-C · ${t('liveBtTitle')}`),
        h(
          'div',
          { style: { display: 'flex', gap: 16, flexWrap: 'wrap', padding: '8px 12px 0' } },
          legendItem('var(--dsw-alias-brand-primary)', false, t('legendLive')),
          legendItem('var(--dsw-alias-label-secondary)', true, t('legendBt')),
          h(
            'span',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 6, font: `500 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)' } },
            h('span', { style: { display: 'inline-block', width: 12, height: 10, background: 'var(--dsw-alias-state-success-primary)', opacity: 0.25, border: '1px solid var(--dsw-alias-state-success-primary)' } }),
            t('legendBand'),
          ),
          h(
            'span',
            { style: { display: 'inline-flex', alignItems: 'center', gap: 6, font: `500 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)' } },
            h('span', { style: { display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: 'var(--dsw-alias-state-error-primary)' } }),
            t('legendBreach'),
          ),
        ),
        h(
          'div',
          { style: { padding: 8, flex: 1, minHeight: 0, overflow: 'hidden' } },
          h(
            'svg',
            { viewBox: `0 0 ${W} ${H}`, width: '100%', height: 'auto', role: 'img', 'aria-label': 'STRAT-C live vs backtest expectation', style: { display: 'block' } },
            h('polygon', { points: bandPoints, fill: 'var(--dsw-alias-state-success-primary)', opacity: 0.13 }),
            h('polyline', { points: toPoints((p) => p.expected), fill: 'none', stroke: 'var(--dsw-alias-label-secondary)', strokeWidth: 1.5, strokeDasharray: '6 5', opacity: 0.8 }),
            h('polyline', { points: toPoints((p) => p.live), fill: 'none', stroke: 'var(--dsw-alias-brand-primary)', strokeWidth: 2.5, strokeLinejoin: 'round' }),
            breached
              ? h('circle', { cx: x(points.length - 1), cy: y(last.live), r: 5, fill: 'var(--dsw-alias-state-error-primary)' })
              : null,
          ),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Agent proposal panel.
    // ------------------------------------------------------------------

    function AgentPanel(props) {
      const t = props.t;
      const snap = props.snap;
      const agent = snap.agent;
      const intent = agent.intent;
      const [tab, setTab] = useState('PROPOSE');
      const [editing, setEditing] = useState(false);
      const [capInput, setCapInput] = useState('');
      const [busy, setBusy] = useState(false);

      useEffect(() => {
        setEditing(false);
      }, [intent === null || intent === undefined ? 'none' : `${intent.status}:${intent.capBps}`]);

      const tabButton = (id, label) =>
        h(
          'button',
          {
            key: id,
            type: 'button',
            onClick: () => setTab(id),
            style: {
              appearance: 'none',
              flex: 1,
              border: `1px solid ${tab === id ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l2)'}`,
              borderRadius: 6,
              background: tab === id ? 'var(--dsw-alias-brand-primary)' : 'transparent',
              color: tab === id ? 'var(--dsw-alias-bg-base)' : 'var(--dsw-alias-label-primary)',
              font: `700 11px ${MONO}`,
              letterSpacing: '0.06em',
              padding: '8px 4px',
              cursor: 'pointer',
            },
          },
          label,
        );

      const sectionLabel = (label) =>
        h('div', { style: { font: `600 10px ${MONO}`, letterSpacing: '0.1em', color: 'var(--dsw-alias-label-secondary)', marginTop: 10 } }, label);

      const statusKey = intent === null || intent === undefined ? null : intent.status === 'STAGED' ? 'statusStaged' : intent.status === 'SENT' ? 'statusSent' : 'statusRejected';
      const statusTone =
        intent === null || intent === undefined
          ? 'var(--dsw-alias-label-secondary)'
          : intent.status === 'STAGED'
            ? 'var(--dsw-alias-state-error-primary)'
            : intent.status === 'SENT'
              ? 'var(--dsw-alias-state-success-primary)'
              : 'var(--dsw-alias-label-secondary)';

      const runAction = async (method, args) => {
        setBusy(true);
        await props.onAction(method, args);
        setBusy(false);
      };

      return h(
        Card,
        { style: { border: '1px solid var(--dsw-alias-brand-primary)', display: 'flex', flexDirection: 'column', height: '100%' } },
        h(PanelTitle, { n: 5, onPointerDown: props.dragHandle }, `${t('agent')} · ${t('agentContext')}: ${agent.context}`),
        h(
          'div',
          { style: { padding: 12, display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0, overflowY: 'auto' } },
          h('div', { style: { display: 'flex', gap: 8 } }, tabButton('OBSERVE', t('tabObserve')), tabButton('PROPOSE', t('tabPropose')), tabButton('CONFIRM', t('tabConfirm')), tabButton('AUTO', t('tabAuto'))),
          tab === 'PROPOSE'
            ? h(
                'div',
                {
                  style: {
                    borderLeft: '3px solid var(--dsw-alias-border-l2)',
                    padding: '6px 10px',
                    font: `500 12px ${MONO}`,
                    color: 'var(--dsw-alias-label-primary)',
                    fontStyle: 'italic',
                  },
                },
                `"${agent.instruction}"`,
              )
            : h(
                'div',
                { style: { font: `400 12px ${MONO}`, color: 'var(--dsw-alias-label-secondary)', padding: '6px 2px' } },
                tab === 'OBSERVE' ? t('observeNote') : tab === 'CONFIRM' ? t('confirmNote') : t('autoNote'),
              ),
          tab === 'PROPOSE' && intent !== null && intent !== undefined
            ? h(
                'div',
                null,
                sectionLabel(t('outcome')),
                h('div', { style: { font: `500 12px ${MONO}`, color: 'var(--dsw-alias-label-primary)', marginTop: 2 } }, agent.outcome),
                sectionLabel(t('constraints')),
                h('div', { style: { font: `500 12px ${MONO}`, color: 'var(--dsw-alias-label-primary)', marginTop: 2 } }, agent.constraints),
                sectionLabel(t('mayDo')),
                h('div', { style: { font: `500 12px ${MONO}`, color: 'var(--dsw-alias-label-primary)', marginTop: 2 } }, agent.mayDo),
                h(
                  'div',
                  {
                    style: {
                      marginTop: 12,
                      border: '1px solid var(--dsw-alias-border-l1)',
                      borderRadius: 6,
                      background: 'var(--dsw-alias-bg-layer-2)',
                      padding: 10,
                    },
                  },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: 8, font: `600 10px ${MONO}`, letterSpacing: '0.08em', color: 'var(--dsw-alias-label-secondary)' } },
                    h('span', null, t('intentPreview')),
                    h('span', { style: { color: statusTone } }, `· ${t(statusKey)}`),
                  ),
                  h(
                    'div',
                    { style: { marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 } },
                    intent.lines.map((line, i) =>
                      h(
                        'div',
                        { key: i, style: { font: `600 12px ${MONO}`, color: i === 0 ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-error-primary)' } },
                        line,
                      ),
                    ),
                    h('div', { style: { font: `600 12px ${MONO}`, color: 'var(--dsw-alias-state-success-primary)', marginTop: 4 } }, intent.metrics),
                    h('div', { style: { font: `600 12px ${MONO}`, color: 'var(--dsw-alias-state-warn-primary)' } }, `${intent.cost} · cap ${intent.capBps} bps`),
                  ),
                ),
                h(
                  'div',
                  { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 } },
                  agent.stamps.map((stamp, i) =>
                    h(
                      'span',
                      {
                        key: i,
                        style: {
                          font: `500 10px ${MONO}`,
                          color: 'var(--dsw-alias-label-secondary)',
                          border: '1px solid var(--dsw-alias-border-l1)',
                          borderRadius: 4,
                          padding: '3px 7px',
                        },
                      },
                      stamp,
                    ),
                  ),
                ),
                editing
                  ? h(
                      'div',
                      { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 } },
                      h('label', { style: { font: `500 11px ${MONO}`, color: 'var(--dsw-alias-label-secondary)' } }, t('costCap')),
                      h('input', {
                        type: 'number',
                        step: 0.5,
                        min: 0.5,
                        max: 10,
                        value: capInput,
                        onChange: (event) => setCapInput(event.target.value),
                        style: {
                          width: 90,
                          background: 'var(--dsw-alias-bg-layer-2)',
                          border: '1px solid var(--dsw-alias-border-l2)',
                          borderRadius: 6,
                          color: 'var(--dsw-alias-label-primary)',
                          font: `600 12px ${MONO}`,
                          padding: '6px 8px',
                        },
                      }),
                      h(
                        Button,
                        {
                          tone: 'var(--dsw-alias-brand-primary)',
                          solid: true,
                          disabled: busy,
                          onClick: () => {
                            const cap = Number.parseFloat(capInput);
                            if (Number.isFinite(cap)) runAction('edit', { capBps: cap });
                            setEditing(false);
                          },
                        },
                        t('save'),
                      ),
                      h(Button, { onClick: () => setEditing(false) }, t('cancel')),
                    )
                  : h(
                      'div',
                      { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 } },
                      intent.status === 'STAGED'
                        ? h(
                            React.Fragment,
                            null,
                            h(Button, { tone: 'var(--dsw-alias-state-success-primary)', solid: true, disabled: busy, onClick: () => runAction('approve') }, t('approveStaged')),
                            h(
                              Button,
                              {
                                disabled: busy,
                                onClick: () => {
                                  setCapInput(String(intent.capBps));
                                  setEditing(true);
                                },
                              },
                              t('edit'),
                            ),
                            h(Button, { tone: 'var(--dsw-alias-state-error-primary)', disabled: busy, onClick: () => runAction('reject') }, t('reject')),
                          )
                        : h(
                            Button,
                            { tone: 'var(--dsw-alias-brand-primary)', solid: true, disabled: busy, onClick: () => runAction('propose') },
                            t('stageNew'),
                          ),
                    ),
              )
            : tab === 'PROPOSE'
              ? h(
                  'div',
                  { style: { display: 'flex', gap: 8, marginTop: 4 } },
                  h(Button, { tone: 'var(--dsw-alias-brand-primary)', solid: true, disabled: busy, onClick: () => runAction('propose') }, t('stageNew')),
                )
              : null,
        ),
      );
    }

    // ------------------------------------------------------------------
    // Alerts + audit trail.
    // ------------------------------------------------------------------

    function AlertsPanel(props) {
      const t = props.t;
      const tierMeta = {
        'NEEDS YOU': { icon: '▲', tone: 'var(--dsw-alias-state-error-primary)', label: t('needsYou') },
        WATCH: { icon: '◆', tone: 'var(--dsw-alias-state-warn-primary)', label: t('watch') },
        DIGEST: { icon: '·', tone: 'var(--dsw-alias-label-secondary)', label: t('digest') },
      };
      return h(
        Card,
        { style: { height: '100%', display: 'flex', flexDirection: 'column' } },
        h(PanelTitle, { n: 6, onPointerDown: props.dragHandle }, `${t('alerts')} · ${t('tiered')}`),
        h(
          'div',
          { style: { padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0, overflowY: 'auto' } },
          props.snap.alerts.map((alert, i) => {
            const meta = tierMeta[alert.tier] || tierMeta.DIGEST;
            return h(
              'div',
              { key: i, style: { font: `600 12px ${MONO}`, color: meta.tone, display: 'flex', gap: 8 } },
              h('span', null, `${meta.icon} ${meta.label} (${alert.count})`),
              h('span', { style: { color: 'var(--dsw-alias-label-primary)', fontWeight: 500 } }, alert.text),
            );
          }),
        ),
      );
    }

    function AuditPanel(props) {
      const t = props.t;
      const entries = props.snap.audit;
      return h(
        Card,
        { style: { height: '100%', display: 'flex', flexDirection: 'column' } },
        h(PanelTitle, { n: 7, onPointerDown: props.dragHandle }, `${t('audit')} · ${t('auditTrail')}`),
        h(
          'div',
          { style: { padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minHeight: 0, overflowY: 'auto' } },
          entries.slice(-12).map((entry, i, arr) =>
            h(
              'div',
              { key: `${entry.time}-${i}`, style: { font: `500 12px ${MONO}` } },
              h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, `${entry.time} `),
              h(
                'span',
                {
                  style: {
                    color: i === arr.length - 1 && props.snap.agent.intent !== null && props.snap.agent.intent.status === 'STAGED'
                      ? 'var(--dsw-alias-state-warn-primary)'
                      : 'var(--dsw-alias-label-primary)',
                  },
                },
                entry.text,
              ),
            ),
          ),
        ),
      );
    }

    // ------------------------------------------------------------------
    // Grid machinery: one absolutely positioned cell per panel, plus the
    // drag-time grid overlay and the origin placeholder.
    // ------------------------------------------------------------------

    function GridItem(props) {
      const pos = props.pos;
      const colW = props.colW;
      const left = pos.col * (colW + GRID.margin);
      const top = pos.row * ROW_STEP;
      const width = pos.colSpan * colW + (pos.colSpan - 1) * GRID.margin;
      const height = pos.rowSpan * GRID.rowH + (pos.rowSpan - 1) * GRID.margin;
      return h(
        'div',
        {
          style: {
            position: 'absolute',
            left,
            top,
            width,
            height,
            zIndex: props.isDragging ? 30 : 1,
            opacity: props.isDragging ? 0.94 : 1,
            boxShadow: props.isDragging ? '0 12px 32px rgba(0, 0, 0, 0.45)' : 'none',
            borderRadius: 8,
            cursor: props.isDragging ? 'grabbing' : 'default',
          },
        },
        h('div', { style: { height: '100%', borderRadius: 8 } }, props.children),
        RESIZE_HANDLES.map((handle) =>
          h('div', {
            key: handle.dir,
            onPointerDown: (event) => props.onResizeStart(event, handle.dir),
            style: { position: 'absolute', ...handle.style, zIndex: 5, touchAction: 'none' },
          }),
        ),
      );
    }

    function gridOverlay(colW, containerH) {
      const lines = [];
      for (let c = 1; c < GRID.cols; c += 1) {
        lines.push(
          h('div', {
            key: `v${c}`,
            style: {
              position: 'absolute',
              left: c * (colW + GRID.margin) - GRID.margin / 2,
              top: 0,
              width: 1,
              height: containerH,
              background: 'var(--dsw-alias-brand-primary)',
              opacity: 0.18,
            },
          }),
        );
      }
      for (let r = 1; r * ROW_STEP < containerH; r += 1) {
        lines.push(
          h('div', {
            key: `h${r}`,
            style: {
              position: 'absolute',
              left: 0,
              top: r * ROW_STEP - GRID.margin / 2,
              width: '100%',
              height: 1,
              background: 'var(--dsw-alias-label-secondary)',
              opacity: 0.12,
            },
          }),
        );
      }
      return h('div', { style: { position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 } }, lines);
    }

    function gridPlaceholder(pos, colW) {
      return h('div', {
        style: {
          position: 'absolute',
          left: pos.col * (colW + GRID.margin),
          top: pos.row * ROW_STEP,
          width: pos.colSpan * colW + (pos.colSpan - 1) * GRID.margin,
          height: pos.rowSpan * GRID.rowH + (pos.rowSpan - 1) * GRID.margin,
          border: '1px dashed var(--dsw-alias-brand-primary)',
          borderRadius: 8,
          opacity: 0.5,
          pointerEvents: 'none',
          zIndex: 2,
        },
      });
    }

    // ------------------------------------------------------------------
    // The main panel page.
    // ------------------------------------------------------------------

    function QmonPanel(props) {
      const t =
        typeof (props && props.t) === 'function' ? props.t : (key, params) => {
          const dict = DICTS.en;
          const template = dict[key] !== undefined ? dict[key] : key;
          return params === undefined ? template : template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
        };
      const [snap, setSnap] = useState(null);
      const [loadError, setLoadError] = useState(null);
      const [actionError, setActionError] = useState(null);
      const [layout, setLayout] = useState(loadLayout);
      const [dragging, setDragging] = useState(false);
      const [dragVisual, setDragVisual] = useState(null);
      const [gridW, setGridW] = useState(0);
      const dragRef = useRef(null);
      const gridRef = useRef(null);

      useEffect(() => {
        let alive = true;
        async function load() {
          try {
            const response = await fetch(STATE_PATH, { cache: 'no-store' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!alive) return;
            setSnap(data);
            setLoadError(null);
          } catch (err) {
            if (alive) setLoadError(String((err && err.message) || err));
          }
        }
        load();
        const timer = setInterval(load, 2500);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, []);

      // Measure the grid container so column widths follow the page width.
      const ready = snap !== null;
      useEffect(() => {
        if (!ready) return undefined;
        const el = gridRef.current;
        if (el === null) return undefined;
        const update = () => setGridW(el.clientWidth);
        update();
        if (typeof ResizeObserver === 'undefined') {
          window.addEventListener('resize', update);
          return () => window.removeEventListener('resize', update);
        }
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
      }, [ready]);

      const colW = gridW >= 160 ? (gridW - GRID.margin * (GRID.cols - 1)) / GRID.cols : 0;

      function startDrag(event, id, mode, dir) {
        if (dragRef.current !== null) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const item = layout.find((it) => it.id === id);
        if (item === undefined) return;
        const startItem = { col: item.col, row: item.row, colSpan: item.colSpan, rowSpan: item.rowSpan };
        dragRef.current = {
          id,
          mode,
          dir: dir || null,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startItem,
          current: { ...startItem },
          moved: false,
        };
        setDragging(true);
        setDragVisual({ id, mode, dir: dir || null, start: { ...startItem }, current: { ...startItem } });
      }

      useEffect(() => {
        if (!dragging) return undefined;
        const onMove = (event) => {
          const d = dragRef.current;
          if (d === null || d.pointerId !== event.pointerId || colW <= 0) return;
          event.preventDefault();
          const dx = event.clientX - d.startX;
          const dy = event.clientY - d.startY;
          if (!d.moved) {
            if (Math.abs(dx) + Math.abs(dy) < 4) return;
            d.moved = true;
          }
          const next = computeDragNext(d, dx, dy, colW);
          d.current = next;
          setDragVisual((prev) => (prev === null ? prev : { ...prev, current: next }));
        };
        const onUp = (event) => {
          const d = dragRef.current;
          if (d === null || d.pointerId !== event.pointerId) return;
          dragRef.current = null;
          setDragging(false);
          setDragVisual(null);
          if (!d.moved) return;
          setLayout((prev) => {
            const next = prev.map((it) => (it.id === d.id ? { ...it, ...d.current } : it));
            resolveCollisions(next, d.id);
            saveLayout(next);
            return next;
          });
        };
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        return () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
        };
      }, [dragging, colW]);

      function resetLayout() {
        const fresh = DEFAULT_LAYOUT.map((it) => ({ ...it }));
        setLayout(fresh);
        saveLayout(fresh);
      }

      async function onAction(method, args) {
        setActionError(null);
        try {
          const response = await fetch(RPC_PATH, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ method, args: args || {} }),
          });
          const data = await response.json().catch(() => null);
          if (data === null) {
            setActionError(t('actionFailed', { error: `host responded with status ${response.status}` }));
            return;
          }
          if (data.ok === true) {
            if (data.state !== undefined && data.state !== null) setSnap(data.state);
          } else {
            setActionError(t('actionFailed', { error: typeof data.error === 'string' ? data.error : 'unknown error' }));
          }
        } catch (err) {
          setActionError(t('actionFailed', { error: String((err && err.message) || err) }));
        }
      }

      if (snap === null) {
        return h(
          'div',
          { style: { padding: 24, font: `500 13px ${MONO}`, color: loadError === null ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-state-error-primary)' } },
          loadError === null ? t('loading') : t('loadFailed', { error: loadError }),
        );
      }

      const effective = layout.map((it) =>
        dragVisual !== null && dragVisual.id === it.id ? { ...it, ...dragVisual.current } : it,
      );
      let totalRows = 1;
      for (const it of effective) totalRows = Math.max(totalRows, it.row + it.rowSpan);
      const containerH = totalRows * ROW_STEP - GRID.margin;

      const dragHandleFor = (id) => (event) => startDrag(event, id, 'move');
      const resizeStartFor = (id) => (event, dir) => startDrag(event, id, 'resize', dir);

      const panelById = {
        topbar: h(TopBar, { t, snap, onAction, onResetLayout: resetLayout, dragHandle: dragHandleFor('topbar') }),
        kpis: h(KpiPanel, { t, snap, dragHandle: dragHandleFor('kpis') }),
        stateplane: h(StatePlane, { t, snap, dragHandle: dragHandleFor('stateplane') }),
        chart: h(LiveBtChart, { t, snap, dragHandle: dragHandleFor('chart') }),
        agent: h(AgentPanel, { t, snap, onAction, dragHandle: dragHandleFor('agent') }),
        alerts: h(AlertsPanel, { t, snap, dragHandle: dragHandleFor('alerts') }),
        audit: h(AuditPanel, { t, snap, dragHandle: dragHandleFor('audit') }),
      };

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: 12,
            height: '100%',
            overflowY: 'auto',
            background: 'var(--dsw-alias-bg-base)',
            boxSizing: 'border-box',
          },
        },
        actionError !== null
          ? h(
              'div',
              {
                style: {
                  font: `600 12px ${MONO}`,
                  color: 'var(--dsw-alias-state-error-primary)',
                  border: '1px solid var(--dsw-alias-state-error-primary)',
                  borderRadius: 6,
                  padding: '8px 12px',
                  flexShrink: 0,
                },
              },
              actionError,
            )
          : null,
        h(
          'div',
          {
            ref: gridRef,
            style: {
              position: 'relative',
              width: '100%',
              minHeight: 240,
              height: colW > 0 ? containerH : 240,
              flexShrink: 0,
              userSelect: dragging ? 'none' : 'auto',
            },
          },
          colW > 0
            ? h(
                React.Fragment,
                null,
                dragging ? gridOverlay(colW, containerH) : null,
                dragVisual !== null ? gridPlaceholder(dragVisual.start, colW) : null,
                effective.map((it) =>
                  h(
                    GridItem,
                    {
                      key: it.id,
                      pos: it,
                      colW,
                      isDragging: dragVisual !== null && dragVisual.id === it.id,
                      onResizeStart: resizeStartFor(it.id),
                    },
                    panelById[it.id] !== undefined ? panelById[it.id] : null,
                  ),
                ),
              )
            : null,
        ),
      );
    }

    // ------------------------------------------------------------------
    // Plugin entry: locale dictionaries, sidebar entry, main panel.
    // ------------------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'qmon-monitor: dictionaries');
        const t = ctx.locale.bind(NS);
        T = t;
        ctx.slots.inject(
          'sidebar.panellist',
          () =>
            ctx.slots.register(
              {
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 18,
                locale: NS,
                label: () => t('panel.label'),
              },
              QmonIcon,
            ),
        );
        ctx.slots.inject(
          'main',
          () =>
            ctx.slots.register(
              {
                name: 'main',
                key: PANEL_ID,
                locale: NS,
                inject: () => ({ t }),
              },
              QmonPanel,
            ),
        );
      },
    };
  },
});
