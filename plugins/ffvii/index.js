/**
 * FFVII-style RPG — Host half.
 *
 * Owns the deterministic game state (src/engine.js), exposes it to the
 * browser panel through an authenticated Connection fetch route, and
 * registers the Narrative Harness tools that let the DeepSeek agent act
 * as the campaign's game master.
 *
 * The plugin is self-contained: it imports nothing from the harness
 * packages (a linked bundle cannot resolve them), so tool definitions are
 * plain ToolDefinition objects with standard JSON Schema.
 *
 * NOTE: story dialogue in the engine is original prose evoking the 1997
 * classic's beats; this recreation does not reproduce the original script.
 */

import Engine from './src/engine.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG_DIR = dirname(fileURLToPath(import.meta.url));
const SAVE_FILE = join(PKG_DIR, 'saves.json');
const RPC_PATH = '/api/ffvii.rpc';

// ---------------------------------------------------------------------------
// Game state singleton + persistence
// ---------------------------------------------------------------------------

let game = null;

function loadSaveFile() {
  try {
    if (existsSync(SAVE_FILE)) {
      const json = JSON.parse(readFileSync(SAVE_FILE, 'utf8'));
      if (json && json.v) return Engine.deserialize(json);
    }
  } catch {
    // Corrupt or unreadable save: fall through to "no save".
  }
  return null;
}

function persist() {
  if (!game) return;
  try {
    writeFileSync(SAVE_FILE, JSON.stringify(Engine.serialize(game)));
  } catch {
    // Read-only install: the session keeps playing in memory.
  }
}

function requireGame() {
  if (!game) throw new Error('No campaign in progress. Start one from the FFVII panel (New Game) or call ffvii_game_action with action "new_game".');
  return game;
}

// ---------------------------------------------------------------------------
// RPC route: the browser panel talks to this endpoint.
// ---------------------------------------------------------------------------

function handleRpcPayload(payload) {
  const method = payload && payload.method;
  const args = (payload && payload.args) || {};
  // Panel-level persistence methods handled here, outside the engine.
  if (method === 'has_save') {
    return { ok: true, has: existsSync(SAVE_FILE) };
  }
  if (method === 'load_saved') {
    const saved = loadSaveFile();
    if (!saved) return { ok: false, error: 'No saved campaign found.' };
    game = saved;
    return { ok: true, state: Engine.serialize(game), node: Engine.currentNode(game), chapter: Engine.chapterOf(game) };
  }
  if (method === 'save_game') {
    requireGame();
    persist();
    return { ok: true, notices: ['Campaign saved.'] };
  }
  if (method === 'new_game') {
    game = Engine.createGame(args.seed);
    const node = Engine.currentNode(game);
    let opening = null;
    if (node.onEnter && !game.flags[`seen_${node.onEnter}`]) {
      // Let enterNode (via the field move) set the seen-flag and run the
      // opening event itself — setting it here would skip the intro.
      opening = Engine.rpc(game, 'field', { action: 'move', nodeId: game.nodeId });
    }
    return { ok: true, state: Engine.serialize(game), result: opening, node: Engine.currentNode(game), chapter: Engine.chapterOf(game) };
  }
  if (!game) {
    if (method === 'catalog') return Engine.rpc(null, 'catalog');
    return { ok: false, error: 'No campaign in progress.' };
  }
  const result = Engine.rpc(game, method, args);
  // Persist at meaningful checkpoints (not on every battle tick).
  if (result.ok && (method === 'field' || (method === 'battle_tick' && result.result) || (method === 'battle_command' && result.ended))) {
    persist();
  }
  return result;
}

// ---------------------------------------------------------------------------
// Tool plumbing (self-contained: no harness-package imports)
// ---------------------------------------------------------------------------

const OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', description: 'Whether the call succeeded.' },
    error: { type: 'string', description: 'Error message when ok is false.' },
    campaign: { type: 'object', additionalProperties: true, description: 'Campaign snapshot: location, party, gil, inventory, flags.' },
    dialogue: { type: 'array', items: { type: 'object', additionalProperties: true }, description: 'Story dialogue lines produced by the call.' },
    notices: { type: 'array', items: { type: 'string' }, description: 'Short system notices.' },
    battle: { description: 'Serialized battle state, when a battle is active or just resolved.' },
  },
};

function toolValue(value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }];
}

function makeTool(name, description, parameters, execute) {
  return {
    name,
    description,
    parameters: Object.assign({ type: 'object', additionalProperties: true }, parameters),
    output: { schema: OUTPUT_SCHEMA, render: (args, value) => toolValue(value) },
    execute,
  };
}

function summarize(g, extra = {}) {
  if (!g) return { ok: false, error: 'No campaign in progress.', ...extra };
  const node = Engine.currentNode(g);
  const ch = Engine.chapterOf(g);
  return {
    ok: true,
    campaign: {
      location: node.name,
      nodeId: node.id,
      disc: ch.disc,
      act: ch.act,
      description: node.desc,
      party: g.party.map((id) => {
        const cs = g.roster[id];
        return { id, name: Engine.CHARACTERS[id].name, level: cs.level, hp: cs.hp, mp: cs.mp };
      }),
      gil: g.gil,
      keyItems: g.keyItems,
      flags: Object.keys(g.flags).filter((f) => g.flags[f] === true),
      inventory: g.inventory,
      inBattle: !!g.battle,
    },
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Plugin entry
// ---------------------------------------------------------------------------

export const inject = ['tools', 'connection'];

export function apply(ctx) {
  // --- Browser RPC route -------------------------------------------------
  ctx.effect(() =>
    ctx.connection.fetch.register({
      path: RPC_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        try {
          const payload = await request.json();
          const result = handleRpcPayload(payload);
          return Response.json(result, { headers: { 'cache-control': 'no-store' } });
        } catch (err) {
          return Response.json({ ok: false, error: String((err && err.message) || err) }, { status: 400 });
        }
      },
    }),
  );

  // --- Narrative Harness tools -------------------------------------------
  ctx.tools.register(
    makeTool(
      'ffvii_get_state',
      'Read the current FFVII-style campaign state: location, act/disc, party (with HP/MP/level), Gil, inventory, key items, story flags, and whether a battle is in progress. Call this before deciding any narrative or combat action.',
      {},
      async () => {
        try {
          return summarize(game);
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_travel',
      'Move the party to a story node (location) by nodeId, running its entry event (dialogue, battles, joins) if pending. Use ffvii_get_state first to see the current location; node ids appear in catalog and error messages.',
      {
        properties: {
          nodeId: { type: 'string', description: 'Target story node id, e.g. "sector1_reactor" or "wall_market".' },
        },
        required: ['nodeId'],
      },
      async (args) => {
        try {
          requireGame();
          const r = Engine.rpc(game, 'field', { action: 'move', nodeId: args.nodeId });
          if (!r.ok) return { ok: false, error: r.error };
          persist();
          return summarize(game, { dialogue: r.dialogue || [], notices: r.notices || [] });
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_story_event',
      'Advance the story at the current location: interact with a hotspot by hotspotId (chest, NPC, object — ids appear in the campaign state and node details), or run the pending entry event when no hotspot is given.',
      {
        properties: {
          hotspotId: { type: 'string', description: 'Optional hotspot id at the current node to interact with.' },
        },
      },
      async (args) => {
        try {
          requireGame();
          let r;
          if (args.hotspotId) r = Engine.rpc(game, 'field', { action: 'interact', hotspotId: args.hotspotId });
          else r = Engine.rpc(game, 'gm', { action: 'advance_story' });
          if (!r.ok) return { ok: false, error: r.error };
          persist();
          return summarize(game, { dialogue: r.dialogue || [], notices: r.notices || [] });
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_battle',
      'Start a battle by encounter id (e.g. "guardScorpionFight", "turksEncounter", "zolomFight", "jenovaLifeFight", "sephirothDuel"). Returns the battle snapshot. Boss encounters cannot be fled; scripted encounters (Turks) resolve as story losses.',
      {
        properties: {
          encounterId: { type: 'string', description: 'Encounter id to start.' },
        },
        required: ['encounterId'],
      },
      async (args) => {
        try {
          requireGame();
          const r = Engine.rpc(game, 'gm', { action: 'start_battle', params: { encounterId: args.encounterId } });
          if (!r.ok) return { ok: false, error: r.error };
          return summarize(game, { battle: r.battle || null });
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_combat_turn',
      'Act inside an active battle. Either submit one party command — command is one of: attack, defend, row, flee, item, <materiaId> (magic/command/summon), __limit (with params.limitId) — with slot (party index 0-2) and params {target: foeSlot, itemId, limitId}. Or set resolveAll:true to simulate the whole battle automatically (engine-driven party AI) and collect rewards. Returns events, battle state, and post-battle rewards.',
      {
        properties: {
          slot: { type: 'integer', description: 'Party member slot (0-based) issuing the command.' },
          command: { type: 'string', description: 'Command id: attack | defend | row | flee | item | <materiaId> | __limit.' },
          params: { type: 'object', additionalProperties: true, description: 'Command parameters: {target, itemId, limitId, ...}.' },
          resolveAll: { type: 'boolean', description: 'True to auto-resolve the entire battle with engine AI.' },
        },
      },
      async (args) => {
        try {
          requireGame();
          if (!game.battle) return { ok: false, error: 'No battle in progress.' };
          if (args.resolveAll) {
            // Engine-driven auto-resolution: simple greedy party AI until the
            // battle ends. Deterministic via the seeded RNG.
            let guard = 0;
            let last = null;
            while (game.battle && guard++ < 4000) {
              const b = game.battle;
              const ready = b.party.find((p) => p.hp > 0 && p.atb >= 100);
              if (ready) {
                const cmd = autoCommand(game, ready);
                last = Engine.rpc(game, 'battle_command', { slot: ready.slot, command: cmd.command, params: cmd.params });
                if (!last.ok) {
                  last = Engine.rpc(game, 'battle_command', { slot: ready.slot, command: 'attack', params: { target: 0 } });
                  if (!last.ok) break;
                }
              } else {
                last = Engine.rpc(game, 'battle_tick', { dt: 250 });
                if (!last.ok) break;
              }
              if (last.result) break;
            }
            persist();
            return summarize(game, { battle: last && last.battle ? last.battle : null, result: last && last.result ? last.result : null });
          }
          const r = Engine.rpc(game, 'battle_command', { slot: args.slot, command: args.command, params: args.params || {} });
          if (!r.ok) return { ok: false, error: r.error };
          if (r.ended) persist();
          return summarize(game, { battle: r.battle || null, events: r.events || [], ended: !!r.ended });
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_materia',
      'Manage Materia: op "list" (characterId) shows equipped + owned; op "equip" (characterId, where: weapon|armor, slot: index, uid: materia instance uid) places a materia; op "unequip" (characterId, where, slot) removes it; op "link" (characterId, where, a, b) toggles the link between two slots so they share AP and support effects; op "grant" (materiaId, level?) adds a new materia to the inventory.',
      {
        properties: {
          op: { type: 'string', enum: ['list', 'equip', 'unequip', 'link', 'grant'], description: 'Materia operation.' },
          characterId: { type: 'string', description: 'Character id (cloud, barret, tifa, aerith, ...).' },
          where: { type: 'string', enum: ['weapon', 'armor'], description: 'Equipment side.' },
          slot: { type: 'integer', description: 'Slot index within the equipment.' },
          uid: { type: 'integer', description: 'Materia instance uid (from list).' },
          a: { type: 'integer', description: 'First slot for link toggle.' },
          b: { type: 'integer', description: 'Second slot for link toggle.' },
          materiaId: { type: 'string', description: 'Materia catalog id for grant (fire, ice, heal, cut, all, hpPlus, ifrit, ...).' },
          level: { type: 'integer', description: 'Level for grant (default 1).' },
        },
        required: ['op'],
      },
      async (args) => {
        try {
          requireGame();
          if (args.op === 'grant') {
            const r = Engine.rpc(game, 'gm', { action: 'grant_materia', params: { materiaId: args.materiaId, level: args.level || 1 } });
            if (!r.ok) return { ok: false, error: r.error };
            persist();
            return summarize(game, { notices: r.notices || [] });
          }
          const r = Engine.rpc(game, 'materia', args);
          if (!r.ok) return { ok: false, error: r.error };
          persist();
          return { ok: true, equipped: r.equipped || null, owned: r.owned || null, notices: r.notices || [] };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_lore',
      'Query the campaign canon database (original reference entries): characters, places, organizations, and systems (Materia, ATB, Limit Break, lifestream, Weapons...). Returns the two best-matching entries plus current campaign context. Use this to answer player questions and to keep narration consistent.',
      {
        properties: {
          query: { type: 'string', description: 'Natural-language question or keywords.' },
        },
        required: ['query'],
      },
      async (args) => {
        try {
          requireGame();
          const r = Engine.ask(game, args.query);
          return { ok: r.ok, answer: r.text, sources: r.sources };
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );

  ctx.tools.register(
    makeTool(
      'ffvii_game_action',
      'General game-master mutations: action is one of new_game (seed?), grant_item {itemId, count}, remove_item {itemId, count}, grant_materia {materiaId, level}, modify_affection {characterId, delta}, join_character {characterId}, set_flag {flag, value}, add_gil {amount}, heal_party, rest_at_inn, travel {nodeId}, start_battle {encounterId}, advance_story, save_game, load_game. Use sparingly and only to serve the story.',
      {
        properties: {
          action: { type: 'string', description: 'GM action id (see description).' },
          params: { type: 'object', additionalProperties: true, description: 'Action parameters.' },
        },
        required: ['action'],
      },
      async (args) => {
        try {
          if (args.action === 'new_game') {
            game = Engine.createGame((args.params && args.params.seed) || undefined);
            return summarize(game, { notices: ['New campaign created.'] });
          }
          if (args.action === 'load_game') {
            const saved = loadSaveFile();
            if (!saved) return { ok: false, error: 'No saved campaign found.' };
            game = saved;
            return summarize(game, { notices: ['Saved campaign loaded.'] });
          }
          requireGame();
          const r = Engine.rpc(game, 'gm', { action: args.action, params: args.params || {} });
          if (!r.ok) return { ok: false, error: r.error };
          persist();
          return summarize(game, { notices: r.notices || [], dialogue: r.dialogue || [] });
        } catch (err) {
          return { ok: false, error: String((err && err.message) || err) };
        }
      },
    ),
  );
}

// ---------------------------------------------------------------------------
// Engine-side auto AI for ffvii_combat_turn resolveAll
// ---------------------------------------------------------------------------

function autoCommand(game, member) {
  const b = game.battle;
  const foes = b.foes.filter((f) => f.hp > 0);
  if (!foes.length) return { command: 'attack', params: { target: 0 } };
  const target = foes[0].slot;
  // Full Limit gauge? Use it.
  if (member.limitGauge >= 100) {
    const limits = Engine.availableLimits(game, member.charId);
    if (limits.length) return { command: '__limit', params: { limitId: limits[limits.length - 1].id } };
  }
  // Use the first magic materia with enough MP.
  for (const { inst } of Engine.equippedMateria(game, member.charId)) {
    const def = Engine.MATERIA[inst.id];
    if (def && def.category === 'magic' && member.mp >= (def.mp || 0)) {
      return { command: inst.id, params: { target } };
    }
  }
  return { command: 'attack', params: { target } };
}