import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  detectAgent, stateFor, EVENT_STATE, recordHook, readSessions, statusLines,
  createAgentWatcher, hooksConfig, alertActions, sessionFile, LINE_W,
} from "../src/agent.js";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "pb-"));
const MIN = 60000;
const HOUR = 60 * MIN;

test("detects which agent fired the hook", () => {
  assert.equal(detectAgent("codex", {}, {}), "codex");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.codex/sessions/x.jsonl" }, {}), "codex");
  assert.equal(detectAgent(undefined, {}, { PLUGIN_ROOT: "/p", CLAUDE_PLUGIN_ROOT: "/p" }), "codex");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.claude/projects/x.jsonl" }, { CLAUDE_PLUGIN_ROOT: "/p" }), "claude");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.claude/projects/x.jsonl" }, { PLUGIN_ROOT: "/p" }), "claude");
  assert.equal(detectAgent("nonsense", {}, {}), "claude");
});

test("hook events map to states", () => {
  const ev = (hook_event_name, tool_name) => stateFor({ hook_event_name, tool_name });
  assert.equal(ev("UserPromptSubmit"), "working");
  assert.equal(ev("PreToolUse", "Bash"), "working");
  assert.equal(ev("PreToolUse", "AskUserQuestion"), "needs");
  assert.equal(ev("PermissionRequest", "Bash"), "needs");
  assert.equal(ev("PostToolUse", "Bash"), "working");
  assert.equal(stateFor({ hook_event_name: "PostToolUse", tool_name: "Bash" }, { state: "needs", tool: "Bash" }), "working", "approved tool ran");
  assert.equal(stateFor({ hook_event_name: "PostToolUse", tool_name: "Read" }, { state: "needs", tool: "Bash" }), null, "a parallel tool finishing doesn't clear needs");
  assert.equal(stateFor({ hook_event_name: "PostToolUse", tool_name: "Read" }, null), "working");
  assert.equal(ev("Stop"), "idle");
  assert.equal(ev("SessionEnd"), "end");
  assert.equal(ev("Notification"), null); // Codex has no Notification event: not used
  assert.equal(stateFor({}), null);
  assert.deepEqual(Object.keys(hooksConfig().hooks), Object.keys(EVENT_STATE));
});

test("hooks config: one command for every event", () => {
  for (const groups of Object.values(hooksConfig().hooks)) assert.equal(groups[0].hooks[0].command, "box hook");
  for (const groups of Object.values(hooksConfig("codex").hooks)) assert.equal(groups[0].hooks[0].command, "box hook codex");
});

test("sessions are separate files; SessionEnd removes one", () => {
  const dir = tmp();
  const opts = (now) => ({ dir, legacy: null, now });
  recordHook({ state: "working", tool: "Bash", agent: "claude", session: "a" }, opts(1000));
  recordHook({ state: "working", tool: "Edit", agent: "codex", session: "b/../x" }, opts(2000));
  recordHook({ state: "needs", tool: "Bash", agent: "claude", session: "a" }, opts(3000));
  const byId = Object.fromEntries(readSessions(dir, 4000, null).map((s) => [s.id, s]));
  assert.equal(byId.a.state, "needs");
  assert.equal(byId.a.since, 1000, "turn clock keeps running through needs");
  assert.equal(byId["b_.._x"].agent, "codex", "session ids can't escape the folder");
  assert.equal(path.dirname(sessionFile("../../etc", dir)), dir);
  recordHook({ state: "end", session: "a" }, opts(5000));
  assert.deepEqual(readSessions(dir, 6000, null).map((s) => s.id), ["b_.._x"]);
  assert.deepEqual(fs.readdirSync(dir), ["b_.._x.json"], "no temp files left behind");
  recordHook({ state: "idle" }, opts(7000));
  assert.ok(fs.existsSync(path.join(dir, "default.json")), "no session_id: default");
});

test("stale working turns idle after 30 min; files idle 6 h are deleted", () => {
  const dir = tmp();
  recordHook({ state: "working", session: "w" }, { dir, legacy: null, now: 0 });
  assert.equal(readSessions(dir, 29 * MIN, null)[0].state, "working");
  assert.equal(readSessions(dir, 31 * MIN, null)[0].state, "idle");
  assert.equal(readSessions(dir, 6 * HOUR + 1, null).length, 0);
  assert.equal(fs.readdirSync(dir).length, 0);
});

test("old single status file: shown until a new hook replaces it", () => {
  const dir = tmp();
  const legacy = path.join(dir, "old-agent.json");
  fs.writeFileSync(legacy, JSON.stringify({ state: "working", since: 0, ts: 0, tool: "Bash", agent: "claude" }));
  assert.equal(readSessions(path.join(dir, "agents"), 1000, legacy)[0].id, "legacy");
  recordHook({ state: "working", session: "s" }, { dir: path.join(dir, "agents"), legacy, now: 2000 });
  assert.equal(fs.existsSync(legacy), false);
  fs.writeFileSync(legacy, "{broken");
  assert.equal(readSessions(path.join(dir, "agents"), 3000, legacy).length, 1, "broken legacy file ignored");
});

const S = (id, state, extra = {}) => ({ id, state, since: 0, ts: 0, tool: "", agent: "claude", ...extra });

test("status: needs > done flash > working > idle, at most 2 lines", () => {
  const now = 161000;
  const sessions = [
    S("i", "idle", { ts: 9 }),
    S("w", "working", { tool: "Bash", ts: 5 }),
    S("n", "needs", { agent: "codex", ts: 1 }),
    S("d", "idle", { ts: 2 }),
  ];
  const flashes = new Map([["d", { kind: "done", left: 3 }]]);
  assert.deepEqual(statusLines(sessions.slice(0, 3), flashes, now), ["codex: needs you!", "claude: working 2:41 > Bash"]);
  assert.deepEqual(statusLines(sessions, flashes, now), ["codex: needs you!", "+2 more"]);
  assert.deepEqual(statusLines([sessions[0], sessions[3]], flashes, now), ["* claude is DONE - your turn! *"]);
  assert.deepEqual(statusLines([sessions[0]], flashes, now), ["claude: idle"], "idle shows only when nothing else does");
  assert.deepEqual(statusLines([], flashes, now), ["agent: no hook (run: box hooks)"]);
});

test("status lines never exceed 33 chars", () => {
  const long = "mcp__some_server__a_really_long_tool_name";
  const lines = statusLines([S("a", "working", { tool: long }), S("b", "needs", { tool: long, agent: "codex" })], new Map(), 99 * 3600000);
  assert.equal(lines.length, 2);
  for (const l of lines) assert.ok(l.length <= LINE_W, l);
});

test("watcher: needs-you and done events, flashes, bell + pause actions", () => {
  let sessions = [S("a", "working", { ts: 1 }), S("b", "working", { agent: "codex", ts: 1 })];
  const w = createAgentWatcher(() => sessions);
  assert.equal(w.working(), "claude");
  sessions = [S("a", "working", { ts: 2 }), S("b", "needs", { agent: "codex", ts: 2 })];
  let ev = w.poll();
  assert.deepEqual(ev, { needs: ["codex"], finished: [] });
  assert.deepEqual(w.lines(60000), ["* codex needs you! *", "claude: working 1:00"]);
  assert.deepEqual(alertActions(ev, { bell: true, autoPause: true }), { bell: true, pause: true });
  assert.deepEqual(alertActions(ev, { bell: false, autoPause: false }), { bell: false, pause: false });
  ev = w.poll();
  assert.deepEqual(ev, { needs: [], finished: [] }, "fires once per transition");
  assert.deepEqual(alertActions(ev, {}), { bell: false, pause: false });

  sessions = [S("a", "idle", { ts: 3 }), S("b", "working", { agent: "codex", ts: 3 })];
  ev = w.poll();
  assert.deepEqual(ev, { needs: [], finished: ["claude"] });
  assert.deepEqual(alertActions(ev, { bell: true, autoPause: true }), { bell: true, pause: false });
  assert.equal(w.lines(0)[0], "* claude is DONE - your turn! *");
  assert.equal(w.working(), "codex");

  for (let i = 0; i < 15; i++) w.poll();
  assert.deepEqual(w.lines(60000), ["codex: working 1:00"], "flash ends");
});

test("watcher: going stale is not 'finished'", () => {
  let sessions = [S("a", "working", { ts: 1 })];
  const w = createAgentWatcher(() => sessions);
  sessions = [S("a", "idle", { ts: 1 })]; // same ts: freshen() made it idle, no hook fired
  assert.deepEqual(w.poll(), { needs: [], finished: [] });
});

// ---------- the real `box hook` process ----------
const BOX = new URL("../bin/box.js", import.meta.url).pathname;
const runHook = (home, payload, args = []) =>
  spawnSync(process.execPath, [BOX, "hook", ...args], { input: typeof payload === "string" ? payload : JSON.stringify(payload), env: { ...process.env, HOME: home, PLUGIN_ROOT: "" }, encoding: "utf8", timeout: 5000 });

test("`box hook` prints nothing, exits 0, writes the session", () => {
  const home = tmp();
  const agentsDir = path.join(home, ".pocket-box", "agents");
  const payloads = [
    { hook_event_name: "UserPromptSubmit", session_id: "c1", transcript_path: `${home}/.claude/projects/x.jsonl` },
    { hook_event_name: "PermissionRequest", session_id: "c1", tool_name: "Bash", transcript_path: `${home}/.claude/projects/x.jsonl` },
    { hook_event_name: "PreToolUse", session_id: "x2", tool_name: "shell", transcript_path: `${home}/.codex/sessions/y.jsonl` },
    { hook_event_name: "Stop", session_id: "x2", transcript_path: `${home}/.codex/sessions/y.jsonl` },
    "not json",
    "",
  ];
  for (const p of payloads) {
    const r = runHook(home, p);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, "", `stdout must stay empty for ${JSON.stringify(p)}`);
  }
  let byId = Object.fromEntries(readSessions(agentsDir, Date.now(), null).map((s) => [s.id, s]));
  assert.equal(byId.c1.state, "needs");
  runHook(home, { hook_event_name: "PostToolUse", session_id: "c1", tool_name: "Read" });
  assert.equal(readSessions(agentsDir, Date.now(), null).find((s) => s.id === "c1").state, "needs", "other tool: still waiting");
  runHook(home, { hook_event_name: "PostToolUse", session_id: "c1", tool_name: "Bash" });
  assert.equal(readSessions(agentsDir, Date.now(), null).find((s) => s.id === "c1").state, "working", "approved: back to work");
  runHook(home, { hook_event_name: "PermissionRequest", session_id: "c1", tool_name: "Bash" });
  byId = Object.fromEntries(readSessions(agentsDir, Date.now(), null).map((s) => [s.id, s]));
  assert.equal(byId.c1.agent, "claude");
  assert.equal(byId.x2.state, "idle");
  assert.equal(byId.x2.agent, "codex");

  runHook(home, { hook_event_name: "SessionEnd", session_id: "c1" });
  assert.equal(fs.existsSync(path.join(agentsDir, "c1.json")), false);

  const old = runHook(home, "", ["working", "codex"]); // pre-0.3 manual hook config
  assert.equal(old.stdout, "");
  assert.equal(JSON.parse(fs.readFileSync(path.join(agentsDir, "default.json"), "utf8")).agent, "codex");
});
