// Coding-agent status. Each hook call writes one small file per agent session
// (~/.pocket-box/agents/<session>.json); the running box reads them all.
import fs from "node:fs";
import path from "node:path";
import { AGENT_DIR, LEGACY_AGENT_FILE } from "./config.js";

const STALE_MS = 30 * 60000; // "working" with no update this long: treat as idle (agent probably died)
const FORGET_MS = 6 * 3600000; // files with no update this long are deleted
const FLASH_SECONDS = 15;
export const LINE_W = 33; // status lines sit under the box: one space + 33 chars = box width

// ---------- hook event -> state: the only place that knows hook names ----------
// Only events BOTH Claude Code and Codex fire: they share one plugin hooks.json.
export const EVENT_STATE = {
  UserPromptSubmit: "working",
  PreToolUse: "working",
  PostToolUse: "working", // the tool ran, so any approval or answer it waited for was given
  PermissionRequest: "needs",
  Stop: "idle",
  SessionEnd: "end",
};
const ASKS_USER = new Set(["AskUserQuestion"]); // a tool that waits for the user's answer
export const STATES = ["working", "needs", "idle"];

// prev: the session's current record. null result = leave the status alone.
export function stateFor(payload = {}, prev = {}) {
  const ev = payload.hook_event_name;
  if (ev === "PreToolUse" && ASKS_USER.has(payload.tool_name)) return "needs";
  // Parallel tool calls: another tool finishing doesn't answer the prompt that's still waiting.
  if (ev === "PostToolUse" && prev?.state === "needs" && payload.tool_name !== prev.tool) return null;
  return EVENT_STATE[ev] || null;
}

// Which agent fired the hook. Claude Code and Codex share one hooks.json format
// (and the same plugin), so tell them apart by what each one passes along.
export const AGENTS = ["claude", "codex"];
export function detectAgent(explicit, payload = {}, env = process.env) {
  if (AGENTS.includes(explicit)) return explicit;
  const transcript = String(payload.transcript_path || "");
  if (transcript.includes("/.codex/")) return "codex";
  if (transcript.includes("/.claude/")) return "claude";
  if (env.PLUGIN_ROOT) return "codex"; // Codex sets it for plugin hooks; Claude Code only sets CLAUDE_PLUGIN_ROOT
  return "claude";
}

// Same shape works in ~/.claude/settings.json and ~/.codex/hooks.json.
export const hooksConfig = (agent = "") => {
  const cmd = () => [{ hooks: [{ type: "command", command: `box hook${agent ? " " + agent : ""}` }] }];
  return { hooks: Object.fromEntries(Object.keys(EVENT_STATE).map((ev) => [ev, cmd()])) };
};

// ---------- session files ----------
const busy = (state) => state === "working" || state === "needs";
const safeId = (id) => String(id || "default").replace(/[^\w.-]/g, "_").slice(0, 100);
export const sessionFile = (id, dir = AGENT_DIR) => path.join(dir, safeId(id) + ".json");
export const readSession = (id, dir = AGENT_DIR) => readJson(sessionFile(id, dir));

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

// Temp file + rename: a reader never sees half a file.
function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

// One hook call. state "end" removes the session.
export function recordHook({ state, tool = "", agent = "claude", session }, { dir = AGENT_DIR, legacy = LEGACY_AGENT_FILE, now = Date.now() } = {}) {
  const file = sessionFile(session, dir);
  if (legacy) fs.rmSync(legacy, { force: true }); // superseded by the per-session files
  if (state === "end") return fs.rmSync(file, { force: true });
  const prev = readSession(session, dir) || {};
  const since = busy(state) && busy(prev.state) ? prev.since : now; // the clock runs for the whole turn
  writeJsonAtomic(file, { state, since, ts: now, tool: busy(state) ? tool : "", agent });
}

export const freshen = (s, now) => (s.state === "working" && now - s.ts > STALE_MS ? { ...s, state: "idle" } : s);

// All live sessions; deletes ones nobody touched for FORGET_MS. Also reads the
// pre-0.3 single status file, so an upgrade mid-turn still shows something.
export function readSessions(dir = AGENT_DIR, now = Date.now(), legacy = LEGACY_AGENT_FILE) {
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((n) => n.endsWith(".json")).map((n) => [n.slice(0, -5), path.join(dir, n)]);
  } catch {}
  if (legacy) files.push(["legacy", legacy]);
  const out = [];
  for (const [id, file] of files) {
    const s = readJson(file);
    if (!s || !STATES.includes(s.state) || !Number.isFinite(s.ts)) continue;
    if (now - s.ts > FORGET_MS) {
      try {
        fs.rmSync(file, { force: true });
      } catch {}
      continue;
    }
    out.push(freshen({ ...s, id, agent: s.agent || "claude" }, now));
  }
  return out;
}

// ---------- what to show ----------
const RANK = { needs: 0, done: 1, working: 2, idle: 3 };
const rankOf = (s, flash) => (s.state === "needs" ? RANK.needs : flash?.kind === "done" ? RANK.done : RANK[s.state]);
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function describe(s, flash, now) {
  const who = s.agent;
  const tool = s.tool ? " > " + s.tool : "";
  if (s.state === "needs") return flash?.kind === "needs" ? `* ${who} needs you! *` : `${who}: needs you!${tool}`;
  if (flash?.kind === "done") return `* ${who} is DONE - your turn! *`;
  if (s.state === "working") return `${who}: working ${clock(now - s.since)}${tool}`;
  return `${who}: idle`;
}

// Up to 2 lines, most urgent first: needs > just-finished flash > working > idle.
// Idle sessions only show when nothing else is going on.
export function statusLines(sessions, flashes = new Map(), now = Date.now()) {
  if (!sessions.length) return ["agent: no hook (run: box hooks)"];
  const ranked = sessions
    .map((s) => ({ s, f: flashes.get(s.id), rank: rankOf(s, flashes.get(s.id)) }))
    .sort((a, b) => a.rank - b.rank || b.s.ts - a.s.ts);
  const active = ranked.filter((x) => x.rank < RANK.idle);
  const show = (x) => describe(x.s, x.f, now).slice(0, LINE_W);
  if (!active.length) return [show(ranked[0])];
  if (active.length > 2) return [show(active[0]), `+${active.length - 1} more`];
  return active.map(show);
}

// Tracks sessions over time. poll() reports what just happened:
// { needs: [agents that just started waiting for you], finished: [agents that just stopped] }.
export function createAgentWatcher(read = () => readSessions()) {
  let sessions = read();
  const flashes = new Map(); // session id -> { kind: "needs" | "done", left }
  return {
    poll() {
      const was = new Map(sessions.map((s) => [s.id, s]));
      sessions = read();
      for (const [id, f] of flashes) if (--f.left <= 0) flashes.delete(id);
      const ev = { needs: [], finished: [] };
      for (const s of sessions) {
        const prev = was.get(s.id);
        const before = prev?.state;
        // Only a real hook update counts: going stale is not "finished".
        if (s.state === before || (prev && prev.ts === s.ts)) continue;
        if (s.state === "needs") {
          flashes.set(s.id, { kind: "needs", left: FLASH_SECONDS });
          ev.needs.push(s.agent);
        } else if (s.state === "idle" && busy(before)) {
          flashes.set(s.id, { kind: "done", left: FLASH_SECONDS });
          ev.finished.push(s.agent);
        } else flashes.delete(s.id);
      }
      return ev;
    },
    lines: (now = Date.now()) => statusLines(sessions, flashes, now),
    // Name of an agent that is working right now, or null.
    working: () => sessions.find((s) => s.state === "working")?.agent ?? null,
    // What the pets should react to: "done" / "needs" while that flash lasts, else null.
    mood() {
      const kinds = [...flashes.values()].map((f) => f.kind);
      return kinds.includes("needs") ? "needs" : kinds.includes("done") ? "done" : null;
    },
    // Name of an agent waiting for you right now, or null.
    needs: () => sessions.find((s) => s.state === "needs")?.agent ?? null,
  };
}

// What the box should do about poll() events, given the player's settings.
export const alertActions = (ev, settings = {}) => ({
  bell: settings.bell !== false && (ev.needs.length > 0 || ev.finished.length > 0),
  pause: settings.autoPause !== false && ev.needs.length > 0,
});
