// Screens fit the box; sessions pause and time themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { IW, IH } from "../src/config.js";
import { frame, THEMES, THEME_NAMES } from "../src/screen.js";
import { createSession } from "../src/session.js";
import { createStats } from "../src/scenes/stats.js";
import { createHub } from "../src/scenes/hub.js";
import { createMenu } from "../src/scenes/menu.js";
import { migrate } from "../src/store.js";
import { GAMES } from "../src/games/index.js";

const FOOT_MAX = IW + 1;
// What the terminal shows: no escapes, and U+FE0E (text-style selector) takes no cell.
const strip = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").replace(/\uFE0E/g, "");
const byId = (id) => GAMES.find((g) => g.id === id);

const fakeStore = (state = migrate({})) => {
  const banks = [];
  return {
    state, banks, save() {}, high: () => 99999, toggle: (k) => (state.settings[k] = !state.settings[k]),
    set: (k, v) => (state.settings[k] = v), careToday: () => ({ glasses: 0, breaks: 0, streak: 0 }),
    gameStats: () => ({ plays: 999, ms: 100 * 3600000, coins: 99999 }),
    bank: (id, score, coins, t) => banks.push({ id, score, coins, ...t }),
  };
};

function assertFits(scene) {
  const g = scene.render();
  assert.equal(g.length, IH);
  for (const row of g) assert.equal(row.length, IW);
  for (const line of scene.footer()) assert.ok(line.length <= FOOT_MAX, `footer too wide: "${line}"`);
  const screen = strip(frame(g, scene.footer(), ["x".repeat(40), "y".repeat(40)])).split("\n");
  assert.ok(screen.length <= 16, `${screen.length} rows`);
  for (const l of screen) assert.ok(l.length <= 36, `too wide: "${l}"`);
}

test("whole UI fits 36x16 with two status lines", () => {
  const store = fakeStore();
  store.state.stats.totals = { playMs: 999 * 3600000, agentPlayMs: 99 * 3600000, gameCoins: 99999, agentCoins: 9999 };
  const noop = () => {};
  assertFits(createHub({ store, games: GAMES, play: noop, openMenu: noop, openStats: noop, quit: noop }));
  assertFits(createMenu({ store, games: GAMES, play: noop, back: noop, openStats: noop }));
  const stats = createStats({ store, games: GAMES, back: noop });
  for (let i = 0; i < 10; i++) {
    assertFits(stats);
    stats.key("\x1b[B");
  }
  for (const def of GAMES) assertFits(createSession(def, { store, onExit: noop, onRestart: noop }));
});

test("stats screen toggles settings and scrolls", () => {
  const store = fakeStore();
  const stats = createStats({ store, games: GAMES, back: () => {} });
  const text = () => stats.render().map((r) => r.join("")).join("\n");
  assert.match(text(), /auto-pause on {2}b bell on/);
  stats.key("a");
  stats.key("b");
  assert.match(text(), /auto-pause off {2}b bell off/);
  assert.match(text(), /c nokia w water off e eye off/);
  for (const name of THEME_NAMES.slice(1)) {
    stats.key("c");
    assert.match(text(), new RegExp(`c ${name} w`));
  }
  stats.key("c");
  assert.equal(store.state.settings.theme, "nokia", "cycles back to the first theme");
  assert.match(text(), /Snake/);
  for (let i = 0; i < 9; i++) stats.key("\x1b[B");
  assert.doesNotMatch(text(), /Snake/);
  assert.match(text(), /Flappy/);
});

test("hub and menu open stats with t; hub shows the agent-coin toast", () => {
  let opened = 0;
  const open = () => opened++;
  const noop = () => {};
  let toast = "+6 coins while claude coded";
  const hub = createHub({ store: fakeStore(), games: GAMES, play: noop, openMenu: noop, openStats: open, quit: noop, takeToast: () => [toast, (toast = "")][0] });
  hub.key("t");
  createMenu({ store: fakeStore(), games: GAMES, play: noop, back: noop, openStats: open }).key("t");
  assert.equal(opened, 2);
  hub.tick();
  assert.match(hub.render()[9].join(""), /\+6 coins while claude coded/);
});

test("needs-you pause: pausable games pause and stay paused; turn-based games don't", () => {
  let t = 0;
  const store = fakeStore();
  const s = createSession(byId("snake"), { store, onExit() {}, onRestart() {}, clock: () => t });
  assert.equal(s.pause(), true);
  assert.equal(s.paused, true);
  assert.match(s.render().map((r) => r.join("")).join(""), /PAUSED/);
  s.tick();
  assert.equal(s.paused, true, "never unpauses by itself");
  assert.equal(createSession(byId("chess"), { store, onExit() {}, onRestart() {} }).pause(), false);
});

test("session records play time, not paused time, and agent time", () => {
  let t = 0;
  let agent = true;
  const store = fakeStore();
  const s = createSession(byId("tetris"), { store, onExit() {}, onRestart() {}, clock: () => t, agentBusy: () => agent });
  for (let i = 0; i < 10; i++) (t += 500), s.tick(); // 5 s playing with the agent working
  agent = false;
  for (let i = 0; i < 4; i++) (t += 500), s.tick(); // 2 s alone
  s.pause();
  t += 60000; // a minute paused
  s.tick();
  s.key("p");
  t += 1000;
  s.key("q");
  assert.equal(store.banks.length, 1);
  assert.equal(store.banks[0].ms, 8000);
  assert.equal(store.banks[0].agentMs, 5000);
});

test("only one box at a time", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const { runningPid, claim, release } = await import("../src/instance.js");
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pb-")), "box.pid");
  assert.equal(runningPid(file), 0, "no pid file");
  claim(file, process.ppid); // a live process that isn't us
  assert.equal(runningPid(file), process.ppid);
  claim(file);
  assert.equal(runningPid(file), 0, "our own pid doesn't block us");
  fs.writeFileSync(file, "999999999");
  assert.equal(runningPid(file), 0, "dead pid is stale");
  claim(file);
  release(file);
  assert.equal(fs.existsSync(file), false);
});

test("themes color the LCD; unknown names fall back to nokia", () => {
  const g = [[..."x".repeat(IW)]];
  for (const [name, t] of Object.entries(THEMES)) assert.ok(frame(g, [], [], name).includes(`\x1b[48;5;${t.bg}m`), name);
  assert.equal(frame(g, [], [], "nope"), frame(g, [], [], "nokia"));
});

test("bricks: starts slow, waits before serving, speeds up gently", () => {
  const bricks = byId("bricks").create();
  assert.ok(bricks.ms >= 150);
  const ballY = () => {
    const grid = Array.from({ length: IH }, () => Array(IW).fill(" "));
    bricks.render(grid);
    return grid.findIndex((row) => row.includes("o"));
  };
  const y0 = ballY();
  for (let i = 0; i < 7; i++) bricks.tick();
  assert.equal(ballY(), y0, "ball rests on the paddle before the serve");
  for (let i = 0; i < 2000 && !bricks.over; i++) bricks.tick();
  assert.ok(bricks.ms >= 90, "never faster than 90 ms");
});

// ---------- 10 games: hotkeys, footers, scrolling ----------

const rows = (scene) => scene.render().map((r) => r.join(""));
const noop = () => {};

test("hub and menu: 0 plays the 10th game, 1-9 the same games as before", () => {
  for (const make of [
    (play) => createHub({ store: fakeStore(), games: GAMES, play, openMenu: noop, openStats: noop, quit: noop }),
    (play) => createMenu({ store: fakeStore(), games: GAMES, play, back: noop, openStats: noop }),
  ]) {
    const played = [];
    const scene = make((def) => played.push(def));
    for (const k of "1234567890") scene.key(k);
    assert.deepEqual(played, [...GAMES.slice(0, 9), GAMES[9]]);
    assert.equal(GAMES[9].id, "pong");
  }
});

test("hub and menu footers are literal and fit", () => {
  const hub = createHub({ store: fakeStore(), games: GAMES, play: noop, openMenu: noop, openStats: noop, quit: noop });
  const menu = createMenu({ store: fakeStore(), games: GAMES, play: noop, back: noop, openStats: noop });
  assert.equal(hub.footer()[0], "1-9,0 play g games t stats q quit");
  assert.equal(menu.footer()[1], "1-9,0 play  t stats  q back");
  for (const line of [...hub.footer(), ...menu.footer()]) assert.ok(line.length <= FOOT_MAX, line);
});

test("menu scrolls: the selected row is always on screen, grid keeps its shape", () => {
  const menu = createMenu({ store: fakeStore(), games: GAMES, play: noop, back: noop, openStats: noop });
  for (let sel = 0; sel < 10; sel++) {
    const g = menu.render();
    assert.equal(g.length, IH);
    for (const row of g) assert.equal(row.length, IW);
    const lines = rows(menu);
    assert.match(lines[0], /^GAMES/);
    const marked = lines.filter((l) => l.startsWith(">"));
    assert.equal(marked.length, 1, `selection ${sel} visible`);
    assert.match(marked[0], new RegExp(`^>${(sel + 1) % 10} ${GAMES[sel].name}`));
    menu.key("\x1b[B");
  }
});

test("menu: 9 downs reach Pong (label 0, HI shown), up 9 times is back at the top", () => {
  const store = { ...fakeStore(), high: (id) => (id === "pong" ? 7 : 3) };
  const menu = createMenu({ store, games: GAMES, play: noop, back: noop, openStats: noop });
  for (let i = 0; i < 9; i++) menu.key("\x1b[B");
  const lines = rows(menu);
  assert.match(lines.find((l) => l.startsWith(">")), /^>0 Pong +HI 7$/);
  assert.equal(lines[9].startsWith(">0 Pong"), true, "Pong is the last row");
  assert.doesNotMatch(lines.join("\n"), /Snake/);
  for (let i = 0; i < 9; i++) menu.key("\x1b[A");
  const top = rows(menu);
  assert.match(top[1], /^>1 Snake/);
  GAMES.slice(0, 9).forEach((def, i) => assert.match(top[i + 1], new RegExp(`^.${i + 1} ${def.name}`)));
});

test("stats screen: scrolled to the bottom, Pong is the last list row", () => {
  const stats = createStats({ store: fakeStore(), games: GAMES, back: noop });
  for (let i = 0; i < 20; i++) stats.key("\x1b[B");
  const lines = rows(stats).map((l) => l.trimEnd());
  assert.match(lines.filter((l) => /Pong|Flappy|Memory/.test(l)).at(-1), /Pong/);
  assert.doesNotMatch(lines.join("\n"), /Snake/);
});
