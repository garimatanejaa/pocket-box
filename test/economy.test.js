// Agent-time coins, save-file migration, stats and settings.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { newAccrual, accrue, agentToast } from "../src/rewards.js";
import { createStore, migrate, SCHEMA } from "../src/store.js";
import { fmtDur } from "../src/util.js";

const MIN = 60000;

// Poll every second for `seconds`, like the app does.
function run(acc, seconds, working, t0) {
  let coins = 0;
  for (let i = 1; i <= seconds; i++) {
    const r = accrue(acc, working, t0 + i * 1000);
    acc = r.acc;
    coins += r.coins;
  }
  return { acc, coins, t: t0 + seconds * 1000 };
}

test("agent coins: 1 per full working minute, wall-clock", () => {
  let r = run(newAccrual(0), 59, true, 0);
  assert.equal(r.coins, 0);
  r = run(r.acc, 1, true, r.t);
  assert.equal(r.coins, 1);
  r = run(r.acc, 30, false, r.t); // idle time doesn't count
  r = run(r.acc, 150, true, r.t);
  assert.equal(r.coins, 2, "2.5 working minutes -> 2 coins, half a minute carried");
  r = run(r.acc, 30, true, r.t);
  assert.equal(r.coins, 1);
});

test("agent coins: big gaps (sleep) don't count", () => {
  const r = accrue(newAccrual(0), true, 10 * MIN);
  assert.equal(r.coins, 0);
});

test("agent coins: max 30 per hour, then a fresh hour", () => {
  let r = run(newAccrual(0), 59 * 60, true, 0);
  assert.equal(r.coins, 30);
  r = run(r.acc, 59, true, r.t); // still the first hour: capped
  assert.equal(r.coins, 0);
  r = run(r.acc, 61, true, r.t); // 60:00 starts a new hour: minutes 60 and 61 pay
  assert.equal(r.coins, 2);
  assert.equal(r.acc.hourCoins, 2);
});

test("agent toast reads well", () => {
  assert.equal(agentToast(6, "claude"), "+6 coins while claude coded");
  assert.equal(agentToast(1, "codex"), "+1 coin while codex coded");
});

const tmpFile = (content) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pb-")), "save.json");
  if (content !== undefined) fs.writeFileSync(f, typeof content === "string" ? content : JSON.stringify(content));
  return f;
};

test("store: a 0.2.x save loads unchanged and gains stats + settings", () => {
  const old = { coins: 42, high: { snake: 12 }, pets: [{ type: "cat", name: "Mochi", full: 80, xp: 3, t: 1 }] };
  const s = createStore(tmpFile(old));
  assert.equal(s.state.v, SCHEMA);
  assert.equal(s.state.coins, 42);
  assert.deepEqual(s.state.high, old.high);
  assert.deepEqual(s.state.pets, old.pets);
  assert.deepEqual(s.state.settings, { autoPause: true, bell: true, theme: "nokia", waterMins: 0, eyeMins: 0 });
  assert.equal(s.high("snake"), 12);
  assert.deepEqual(s.gameStats("snake"), { plays: 0, ms: 0, coins: 0 });
  assert.equal(createStore(tmpFile("{broken")).state.coins, 3, "broken save -> defaults");
  assert.equal(createStore(tmpFile()).state.v, SCHEMA, "no save -> defaults");
  assert.deepEqual(migrate({ settings: { bell: false } }).settings, { autoPause: true, bell: false, theme: "nokia", waterMins: 0, eyeMins: 0 });
});

test("store: bank records per-game and total stats; settings toggle and persist", () => {
  const file = tmpFile();
  const s = createStore(file);
  s.bank("snake", 9, 9, { ms: 60000, agentMs: 30000 });
  s.bank("snake", 4, 4, { ms: 1000 });
  s.bank("chess", 1, -5); // never take coins away
  s.earnAgent(6);
  s.toggle("bell");
  const again = createStore(file);
  assert.deepEqual(again.gameStats("snake"), { plays: 2, ms: 61000, coins: 13 });
  assert.equal(again.high("snake"), 9);
  assert.equal(again.gameStats("chess").plays, 1);
  assert.deepEqual(again.state.stats.totals, { playMs: 61000, agentPlayMs: 30000, gameCoins: 13, agentCoins: 6 });
  assert.equal(again.state.coins, 3 + 13 + 6);
  assert.equal(again.state.settings.bell, false);
});

test("durations are short", () => {
  assert.equal(fmtDur(45000), "45s");
  assert.equal(fmtDur(12 * MIN), "12m");
  assert.equal(fmtDur(185 * MIN), "3h05");
});
