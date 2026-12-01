// The Claude Code plugin must agree with the npm package.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { hooksConfig } from "../src/agent.js";

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const commandsByEvent = (hooks) =>
  Object.fromEntries(Object.entries(hooks).map(([ev, groups]) => [ev, groups.flatMap((g) => g.hooks.map((h) => h.command.replace(/^.* hook\b/, "hook")))]));

test("plugin version matches package.json", () => {
  assert.equal(read(".claude-plugin/plugin.json").version, read("package.json").version);
});

test("plugin hooks match `box hooks`", () => {
  assert.deepEqual(commandsByEvent(read("hooks/hooks.json").hooks), commandsByEvent(hooksConfig().hooks));
});
