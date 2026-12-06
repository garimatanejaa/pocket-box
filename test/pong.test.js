// Pong: registry, hotkeys, field, ball, computer, payout, quit/pause.
import { test } from "node:test";
import assert from "node:assert/strict";
import { IW, IH, REWARD } from "../src/config.js";
import { grid } from "../src/screen.js";
import { digitOf } from "../src/keys.js";
import { createSession } from "../src/session.js";
import { createStore, migrate } from "../src/store.js";
import { createPaddle } from "../src/games/shared.js";
import { GAMES } from "../src/games/index.js";
import pong, { matchResult } from "../src/games/pong.js";

const UP = "\x1b[A";
const DOWN = "\x1b[B";
const PX = 1;
const CX = IW - 2;

// Small seeded PRNG so every match is repeatable.
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A session around a seeded Pong, with the game instance exposed for reading the grid.
function setup(seed = 1) {
  const m = { banks: [], exits: 0, restarts: 0, lag: mulberry32(seed ^ 0x9e3779b9) };
  const rand = mulberry32(seed);
  const def = { ...pong, create: () => (m.game = pong.create({ rand })) };
  const store = { high: () => 0, bank: (id, score, coins) => m.banks.push({ id, score, coins }) };
  m.s = createSession(def, { store, onExit: () => m.exits++, onRestart: () => m.restarts++ });
  return m;
}

// What is on screen: the ball cell and the first row of each paddle.
function snap(m) {
  const g = grid();
  m.game.render(g);
  const col = (x) => g.findIndex((r) => r[x] === "█");
  const y = g.findIndex((r) => r.includes("o"));
  return { grid: g, ball: { x: g[y].indexOf("o"), y }, me: col(PX), cpu: col(CX), status: m.game.status() };
}
const points = (status) => status.match(/you (\d+) {2}cpu (\d+)/).slice(1).map(Number);
const text = (m) => m.s.render().map((r) => r.join("")).join("\n");

// The player keeps the ball `offset` rows below its paddle's top row; lapse = chance to doze off.
function steer(m, offset, lapse) {
  if (m.lag() < lapse) return;
  const { ball, me } = snap(m);
  const target = ball.y - offset;
  if (me < target) m.s.key("j");
  else if (me > target) m.s.key("k");
}

// Play a whole match. each(before, after, m) sees every tick.
function run(m, { offset = () => 1, lapse = 0, max = 5000, each } = {}) {
  for (let t = 0; t < max && !m.game.over; t++) {
    steer(m, offset(), lapse);
    const before = snap(m);
    m.s.tick();
    each?.(before, snap(m), m);
  }
  return m;
}

const tickN = (m, n) => {
  for (let i = 0; i < n; i++) m.s.tick();
};

// Play until the player has scored at least one point (and the match is still on).
function untilPlayerScores(m) {
  for (let t = 0; t < 5000 && points(m.game.status())[0] < 1 && !m.game.over; t++) {
    steer(m, 1, 0);
    m.s.tick();
  }
  return points(m.game.status())[0];
}

// 200 matches: a player who tracks the ball but dozes off a third of the time.
const MATCHES = Array.from({ length: 200 }, (_, i) => {
  const m = run(setup(i + 1), { lapse: 0.35 });
  const [you, cpu] = points(m.game.status());
  return { m, you, cpu };
});

// ---------- registry and hotkeys ----------

test("registry: pong is the 10th game, the first nine are unchanged", () => {
  assert.equal(GAMES.length, 10);
  assert.deepEqual(
    GAMES.map((g) => g.id),
    ["snake", "catch", "bricks", "chess", "tetris", "2048", "mines", "memory", "flappy", "pong"],
  );
  assert.equal(new Set(GAMES.map((g) => g.id)).size, 10);
  const def = GAMES[9];
  assert.ok(def.id && def.name && def.hint && typeof def.create === "function");
});

test("digitOf: 1-9 are games 1-9, 0 is the 10th, nothing else is a digit key", () => {
  assert.equal(digitOf("0"), 9);
  for (let i = 1; i <= 9; i++) assert.equal(digitOf(String(i)), i - 1);
  for (const k of [UP, DOWN, "\x1b[C", "\x1b[D", "a", "p", " ", "", "10", "19", "00"]) assert.equal(digitOf(k), -1, JSON.stringify(k));
});

// ---------- vertical paddle ----------

test("createPaddle y axis: 1 row per key, clamped, left/right ignored; x axis unchanged", () => {
  const p = createPaddle(3, 1, "y");
  assert.equal(p.y, 3);
  assert.equal(p.x, undefined);
  p.key("w");
  assert.equal(p.y, 2);
  p.key("\x1b[C");
  p.key("h");
  assert.equal(p.y, 2);
  for (let i = 0; i < 20; i++) p.key("s");
  assert.equal(p.y, IH - 3);
  for (let i = 0; i < 20; i++) p.key("k");
  assert.equal(p.y, 0);
  assert.ok(p.covers(2) && !p.covers(3));
  const h = createPaddle(6);
  assert.equal(h.x, (IW - 6) >> 1);
  h.key(UP);
  assert.equal(h.x, (IW - 6) >> 1, "x paddle ignores vertical keys");
  h.key("\x1b[D");
  assert.equal(h.x, ((IW - 6) >> 1) - 3);
});

// ---------- field and controls ----------

test("new session: paddles centred, one ball at the centre", () => {
  const m = setup();
  const { grid: g, ball, me, cpu } = snap(m);
  assert.equal(g.length, IH);
  for (const row of g) assert.equal(row.length, IW);
  assert.equal(me, 3);
  assert.equal(cpu, 3);
  for (const y of [3, 4, 5]) assert.ok(g[y][PX] === "█" && g[y][CX] === "█");
  assert.equal(g.flat().filter((c) => c === "█").length, 6);
  assert.equal(g.flat().filter((c) => c === "o").length, 1);
  assert.deepEqual(ball, { x: 16, y: 5 });
});

test("player paddle: up/w/k and down/s/j move 1 row, clamp, ignore left/right", () => {
  for (const [k, d] of [[UP, -1], ["w", -1], ["k", -1], [DOWN, 1], ["s", 1], ["j", 1]]) {
    const m = setup();
    m.s.key(k);
    assert.equal(snap(m).me, 3 + d, JSON.stringify(k));
  }
  const m = setup();
  for (const k of ["\x1b[C", "\x1b[D", "a", "d", "h", "l"]) m.s.key(k);
  assert.equal(snap(m).me, 3);
  for (let i = 0; i < 20; i++) m.s.key("k");
  assert.equal(snap(m).me, 0);
  for (let i = 0; i < 20; i++) m.s.key("j");
  assert.equal(snap(m).me, IH - 3);
});

test("ball bounces off the top and bottom walls and never leaves the grid", () => {
  let bounces = 0;
  const m = run(setup(3), {
    lapse: 0.2,
    each(a, b) {
      assert.ok(b.ball.y >= 0 && b.ball.y < IH);
      const dy = b.ball.y - a.ball.y;
      if ((a.ball.y === 0 && dy > 0) || (a.ball.y === IH - 1 && dy < 0)) bounces++;
    },
  });
  assert.ok(bounces > 0);
  assert.ok(m.game.over);
});

// ---------- ball, serve and speed ----------

test("serve: ball waits 6 ticks, then goes diagonally toward the player", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const m = setup(seed);
    tickN(m, 6);
    assert.deepEqual(snap(m).ball, { x: 16, y: 5 }, "still after 6 ticks");
    m.s.tick();
    const { ball } = snap(m);
    assert.equal(ball.x, 15);
    assert.ok(ball.y === 4 || ball.y === 6, "never flat");
    assert.equal(m.game.ms, 90);
  }
});

test("serve after a point: same pause, diagonal, toward whoever lost the point", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const m = setup(seed);
    run(m, {
      lapse: 0.35,
      each(a, b) {
        const [p0, c0] = points(a.status);
        const [p1, c1] = points(b.status);
        if ((p1 === p0 && c1 === c0) || m.game.over) return;
        assert.deepEqual(b.ball, { x: 16, y: 5 });
        tickN(m, 6);
        assert.deepEqual(snap(m).ball, { x: 16, y: 5 }, "6 ticks of waiting");
        assert.equal(m.game.ms, 90, "speed stays reset during the pause");
        m.s.tick();
        const { ball } = snap(m);
        assert.equal(ball.x, p1 > p0 ? 17 : 15, "toward the side that lost");
        assert.equal(Math.abs(ball.y - 5), 1, "diagonal");
        seen.add(p1 > p0);
      },
    });
  }
  assert.deepEqual([...seen].sort(), [false, true], "both kinds of point were checked");
});

test("paddle hits send the ball out by zone: top up, middle flat, bottom down; away from the paddle", () => {
  const zones = new Set();
  const rng = mulberry32(99);
  for (let seed = 1; seed <= 30; seed++) {
    const m = setup(seed);
    let pending = null;
    run(m, {
      offset: () => Math.floor(rng() * 3),
      each(a, b) {
        if (pending) {
          const { zone, side, y } = pending;
          pending = null;
          const dy = Math.max(-1, Math.min(1, zone - 1));
          if (y + dy >= 0 && y + dy < IH) assert.equal(b.ball.y - a.ball.y, dy, `zone ${zone}`);
          assert.equal(b.ball.x - a.ball.x, side === "me" ? 1 : -1, "heads for the other side");
          zones.add(zone);
        }
        const hitX = b.ball.x === a.ball.x && (b.ball.x === PX + 1 || b.ball.x === CX - 1);
        if (hitX) {
          const side = b.ball.x === PX + 1 ? "me" : "cpu";
          pending = { zone: b.ball.y - (side === "me" ? b.me : b.cpu), side, y: b.ball.y };
        }
      },
    });
  }
  assert.deepEqual([...zones].sort(), [0, 1, 2]);
});

test("a ball that gets past a paddle scores for the other side; it never tunnels", () => {
  let cpuPts = 0;
  let mePts = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const m = setup(seed);
    run(m, {
      lapse: seed % 2 ? 1 : 0.35, // an idle player half the time
      each(a, b) {
        assert.ok(b.ball.x >= PX + 1 && b.ball.x <= CX - 1, `x=${b.ball.x}`);
        assert.ok(Math.abs(b.ball.x - a.ball.x) <= 1 || (b.ball.x === 16 && b.ball.y === 5), "one column per tick");
        const [[p0, c0], [p1, c1]] = [points(a.status), points(b.status)];
        if (c1 > c0) (cpuPts++, assert.equal(a.ball.x, PX + 1), assert.equal(c1, c0 + 1));
        if (p1 > p0) (mePts++, assert.equal(a.ball.x, CX - 1), assert.equal(p1, p0 + 1));
      },
    });
  }
  assert.ok(cpuPts > 0 && mePts > 0);
});

test("ms: 90, -5 per hit by either side, floor 45, back to 90 after a point", () => {
  let hits = 0;
  let sawFloor = false;
  for (let seed = 1; seed <= 60; seed++) {
    const m = setup(seed);
    assert.equal(m.game.ms, 90);
    let rally = 0;
    run(m, {
      each(a, b) {
        const [p0, c0] = points(a.status);
        const [p1, c1] = points(b.status);
        if (p1 !== p0 || c1 !== c0) rally = 0;
        else if (b.ball.x === a.ball.x && (b.ball.x === PX + 1 || b.ball.x === CX - 1)) (rally++, hits++);
        assert.equal(m.game.ms, Math.max(45, 90 - 5 * rally));
        assert.ok(m.game.ms >= 45 && m.game.ms <= 90);
        if (m.game.ms === 45) sawFloor = true;
      },
    });
  }
  assert.ok(hits > 100);
  assert.ok(sawFloor, "a rally long enough to hit the floor was checked");
});

// ---------- computer ----------

test("computer paddle moves at most 1 row per tick and stays on the grid", () => {
  for (let seed = 1; seed <= 10; seed++) {
    run(setup(seed), {
      lapse: 0.3,
      each(a, b) {
        assert.ok(Math.abs(b.cpu - a.cpu) <= 1);
        assert.ok(b.cpu >= 0 && b.cpu <= IH - 3);
      },
    });
  }
});

test("200 matches: the computer wins some and the player wins some", () => {
  assert.ok(MATCHES.every(({ m }) => m.game.over), "every match ends");
  const wins = MATCHES.filter((x) => x.you === 5).length;
  assert.ok(wins >= 1, `player wins ${wins}`);
  assert.ok(wins <= 199, "computer wins at least one");
});

// ---------- scoring and payout ----------

test("status shows both scores and fits next to HI", () => {
  const m = setup();
  assert.equal(m.game.status(), "PONG  you 0  cpu 0");
  for (const { m: x } of MATCHES.slice(0, 20)) {
    assert.match(x.game.status(), /^PONG {2}you \d {2}cpu \d$/);
    assert.ok(x.game.status().length <= IW - "HI 10".length - 1);
  }
});

test("matchResult: win is 5 + margin for 10 coins, loss is your points for 1 coin", () => {
  for (let c = 0; c <= 4; c++) assert.deepEqual(matchResult(5, c), { win: true, score: 10 - c, coins: REWARD.win });
  assert.equal(matchResult(5, 0).score, 10);
  assert.equal(matchResult(5, 4).score, 6);
  for (let p = 0; p <= 4; p++) assert.deepEqual(matchResult(p, 5), { win: false, score: p, coins: REWARD.loss });
});

test("match end: over, ball stops, one bank with the right score and coins, banner shows the payout", () => {
  for (const { m, you, cpu } of MATCHES) {
    assert.ok(you === 5 || cpu === 5);
    assert.ok(you < 5 || cpu < 5);
    assert.equal(m.banks.length, 1, "banked once, as soon as it ended");
    const [bank] = m.banks;
    assert.equal(bank.id, "pong");
    if (you === 5) {
      assert.deepEqual([bank.score, bank.coins], [5 + (5 - cpu), 10]);
      assert.match(text(m), /YOU WIN!/);
      assert.match(text(m), /\+10 coins/);
    } else {
      assert.deepEqual([bank.score, bank.coins], [you, 1]);
      assert.match(text(m), /YOU LOSE/);
      assert.match(text(m), /\+1 coins/);
    }
    const before = snap(m).ball;
    tickN(m, 10);
    assert.deepEqual(snap(m).ball, before, "ball stopped");
    m.s.key("q");
    assert.equal(m.banks.length, 1, "q after the end does not bank again");
  }
});

test("a lower score never lowers the high score", () => {
  const store = createStore("/nonexistent-dir/x.json");
  store.bank("pong", 6, REWARD.win);
  store.bank("pong", 4, REWARD.loss);
  assert.equal(store.high("pong"), 6);
});

test("saves without pong load with high 0 and leave other games alone", () => {
  assert.equal(migrate({}).high.pong, undefined);
  const save = { coins: 42, high: { snake: 7 }, stats: { games: { snake: { plays: 2, ms: 5, coins: 7 } } } };
  const s = migrate(save);
  assert.equal(s.coins, 42);
  assert.deepEqual(s.high, { snake: 7 });
  assert.deepEqual(s.stats.games, save.stats.games);
});

// ---------- quit, restart, pause ----------

test("quit mid-match banks your points and pays 0 coins: running, serving, paused", () => {
  for (const state of ["running", "serving", "paused"]) {
    for (let seed = 1; seed <= 5; seed++) {
      const m = setup(seed);
      const p = untilPlayerScores(m);
      assert.ok(p >= 1 && !m.game.over, "player has points and the match is on");
      if (state === "serving") assert.ok(snap(m).ball.x === 16, "just after a point: serve pause");
      if (state === "running") {
        for (let t = 0; t < 20 && snap(m).ball.x === 16 && !m.game.over; t++) m.s.tick();
      }
      if (state === "paused") m.s.key("p");
      if (m.game.over) continue;
      const [now] = points(m.game.status());
      m.s.key("q");
      assert.equal(m.banks.length, 1, state);
      assert.deepEqual([m.banks[0].score, m.banks[0].coins], [now, 0], state);
      assert.equal(m.exits, 1);
    }
  }
});

test("r does nothing mid-match; after the end r restarts and q does not bank twice", () => {
  const m = setup(2);
  m.s.key("r");
  assert.equal(m.restarts, 0);
  assert.equal(snap(m).me, 3);
  run(m);
  assert.ok(m.game.over);
  assert.equal(m.banks.length, 1);
  m.s.key("q");
  assert.equal(m.banks.length, 1);
  m.s.key("r");
  assert.equal(m.restarts, 1);
});

test("p and space pause: ball and computer freeze; again resumes; auto-pause works", () => {
  for (const k of ["p", " "]) {
    const m = setup(4);
    tickN(m, 12);
    const before = snap(m);
    m.s.key(k);
    assert.equal(m.s.paused, true);
    assert.match(text(m), /PAUSED/);
    m.s.key("k");
    tickN(m, 15);
    const frozen = snap(m);
    assert.deepEqual([frozen.ball, frozen.cpu, frozen.me], [before.ball, before.cpu, before.me]);
    m.s.key(k);
    assert.equal(m.s.paused, false);
    tickN(m, 3);
    assert.notDeepEqual(snap(m).ball, before.ball);
  }
  const m = setup(4);
  assert.equal(m.s.pause(), true);
  assert.equal(m.s.paused, true);
});
