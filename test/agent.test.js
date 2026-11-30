import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { detectAgent, writeAgent, readAgent, createAgentWatcher, hooksConfig } from "../src/agent.js";

test("detects which agent fired the hook", () => {
  assert.equal(detectAgent("codex", {}, {}), "codex");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.codex/sessions/x.jsonl" }, {}), "codex");
  assert.equal(detectAgent(undefined, {}, { PLUGIN_ROOT: "/p", CLAUDE_PLUGIN_ROOT: "/p" }), "codex");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.claude/projects/x.jsonl" }, { CLAUDE_PLUGIN_ROOT: "/p" }), "claude");
  assert.equal(detectAgent(undefined, { transcript_path: "/Users/me/.claude/projects/x.jsonl" }, { PLUGIN_ROOT: "/p" }), "claude");
  assert.equal(detectAgent("nonsense", {}, {}), "claude");
});

test("status line names the agent", () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pb-")), "agent.json");
  writeAgent("working", "Bash", "codex", file, 1000);
  const w = createAgentWatcher(() => readAgent(file, 61000));
  assert.equal(w.line(61000), "codex: working 1:00 > Bash");
  writeAgent("idle", "", "codex", file, 62000);
  assert.equal(w.poll(), true);
  assert.equal(w.line(), "* codex is DONE - your turn! *");
});

test("codex hooks pass the agent name", () => {
  assert.equal(hooksConfig("codex").hooks.Stop[0].hooks[0].command, "box hook idle codex");
  assert.equal(hooksConfig().hooks.Stop[0].hooks[0].command, "box hook idle");
});
