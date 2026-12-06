// Every registered game must survive random play and keep the LCD shape.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GAMES } from "../src/games/index.js";
import { createSession } from "../src/session.js";
import { IW, IH } from "../src/config.js";

const FOOT_MAX = IW + 1; // footer lines are indented one space inside the box width

const KEYS = ["\x1b[A", "\x1b[B", "\x1b[C", "\x1b[D", " ", "\r", "f", "x", "c", "+", "-", "p", "p", "r"];
const fakeStore = () => {
  const banks = [];
  return { banks, high: () => 0, bank: (id, score, coins) => banks.push({ id, score, coins }) };
};

for (const def of GAMES) {
  test(`${def.id}: survives random play`, () => {
    assert.ok(def.id && def.name && def.hint && typeof def.create === "function");
    for (let round = 0; round < 5; round++) {
      const store = fakeStore();
      let restarted = false;
      const s = createSession(def, { store, onExit: () => {}, onRestart: () => (restarted = true) });
      for (let i = 0; i < 400 && !restarted; i++) {
        if (Math.random() < 0.6) s.key(KEYS[Math.floor(Math.random() * KEYS.length)]);
        else s.tick();
        const g = s.render();
        assert.equal(g.length, IH);
        for (const row of g) assert.equal(row.length, IW);
        for (const line of s.footer()) assert.ok(line.length <= FOOT_MAX, `footer too wide: "${line}"`);
        assert.ok(s.ms > 0);
      }
      s.key("q");
      assert.equal(store.banks.length, 1, "pays out exactly once");
      assert.ok(store.banks[0].coins >= 0);
    }
  });
}

test("ids are unique and fit the 1-9,0 hotkeys", () => {
  assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length);
  assert.ok(GAMES.length <= 10);
});
