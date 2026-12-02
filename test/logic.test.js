import { test } from "node:test";
import assert from "node:assert/strict";
import { START, legalMoves, applyMove, inCheck } from "../src/games/chess/engine.js";
import { slideLine, move, canMove } from "../src/games/g2048.js";
import { createField } from "../src/games/mines.js";
import { createWell } from "../src/games/tetris.js";
import { feed, adopt, newPet, decay } from "../src/pets.js";
import { parseKeys, dirOf, moveCursor } from "../src/keys.js";
import { PETS } from "../src/config.js";

test("chess: 20 opening moves, fool's mate is mate", () => {
  assert.equal(legalMoves(START, "w").length, 20);
  const sq = (s) => (8 - Number(s[1])) * 8 + "abcdefgh".indexOf(s[0]);
  let b = START;
  for (const [f, t] of [["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"]]) b = applyMove(b, { from: sq(f), to: sq(t) });
  assert.ok(inCheck(b, "w"));
  assert.equal(legalMoves(b, "w").length, 0);
});

test("chess: pawn promotes to queen", () => {
  const b = Array(64).fill(".");
  b[8] = "P"; // a7
  b[63] = "K";
  b[56] = "k";
  assert.equal(applyMove(b, { from: 8, to: 0 })[0], "Q");
});

test("2048: merges each pair once", () => {
  assert.deepEqual(slideLine([2, 2, 2, 2]), { line: [4, 4, 0, 0], gained: 8 });
  assert.deepEqual(slideLine([0, 2, 0, 2]).line, [4, 0, 0, 0]);
  assert.deepEqual(slideLine([4, 4, 8, 0]).line, [8, 8, 0, 0]);
  const b = [2, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.deepEqual(move(b, "right").board.slice(0, 4), [0, 0, 0, 4]);
  assert.equal(move(b, "up").moved, false);
  assert.equal(canMove([2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2]), false);
});

test("mines: first reveal is safe and floods", () => {
  for (let i = 0; i < 50; i++) {
    const f = createField(10, 8, 12);
    assert.equal(f.reveal(5, 4), true);
    assert.ok(f.opened >= 1);
    assert.equal(f.at(5, 4).n, 0); // start cell's neighbourhood is mine-free
  }
});

test("tetris: full rows clear", () => {
  const w = createWell();
  w.rows[19].fill(true);
  w.rows[18].fill(true);
  w.rows[17][0] = true;
  assert.equal(w.clear(), 2);
  assert.equal(w.rows[19][0], true);
  assert.equal(w.rows.length, 20);
});

test("pets: feed and adopt spend coins", () => {
  const state = { coins: 1, pets: [newPet([])] };
  state.pets[0].full = 50;
  feed(state, 0);
  assert.equal(state.coins, 0);
  assert.equal(state.pets[0].full, 75);
  assert.match(feed(state, 0), /no coins/);
  state.coins = PETS.adoptCost;
  adopt(state);
  assert.equal(state.pets.length, 2);
  assert.notEqual(state.pets[0].type, state.pets[1].type);
  const p = { full: 50, t: 0 };
  decay([p], PETS.decayMinutes * 60000 * 3);
  assert.equal(p.full, 47);
});

test("keys: arrow sequences stay whole", () => {
  assert.deepEqual(parseKeys("a\x1b[Aq\x1bOB"), ["a", "\x1b[A", "q", "\x1bOB"]);
  assert.deepEqual(dirOf("\x1b[D"), [-1, 0]);
  assert.deepEqual(moveCursor({ x: 0, y: 0 }, "h", 3, 3), { x: 0, y: 0 });
});

test("chess: castling both ways, never through check, lost once the rook moves", async () => {
  const { START: S, legalMoves: lm, applyMove: am, bestMove, levelOpts, LEVELS } = await import("../src/games/chess/engine.js");
  const mk = (clear) => { const b = S.slice(); for (const i of clear) b[i] = "."; return b; };
  const kingTo = (b, c = "w") => lm(b, c).filter((m) => m.from === (c === "w" ? 60 : 4)).map((m) => m.to).sort((a, z) => a - z);
  const b = mk([57, 58, 59, 61, 62]);
  assert.deepEqual(kingTo(b), [58, 59, 61, 62]);
  const k = am(b, { from: 60, to: 62 });
  assert.equal(k[62], "K"); assert.equal(k[61], "R"); assert.equal(k[63], "."); assert.equal(k.rights, "kq");
  const q = am(b, { from: 60, to: 58 });
  assert.equal(q[58], "K"); assert.equal(q[59], "R"); assert.equal(q[56], ".");
  const hit = mk([57, 58, 59, 61, 62, 53]); hit[21] = "r"; // black rook eyes f1
  assert.deepEqual(kingTo(hit), [58, 59], "no kingside castle through an attacked square");
  assert.deepEqual(kingTo(am(am(b, { from: 63, to: 62 }), { from: 62, to: 63 })), [58, 59, 61], "rook moved: no kingside castle");
  assert.deepEqual(kingTo(mk([1, 2, 3, 5, 6]), "b"), [2, 3, 5, 6]);
  assert.deepEqual(LEVELS, [1, 5]);
  // levels 2-5 find mate in one (fool's mate: ...Qh4#)
  let fm = S;
  for (const [f, t] of [[53, 45], [12, 28], [54, 38]]) fm = am(fm, { from: f, to: t });
  for (let lv = 2; lv <= 5; lv++) {
    const mv = bestMove(fm, "b", ...levelOpts(lv));
    assert.deepEqual([mv.from, mv.to], [3, 39], `level ${lv} plays Qh4#`);
  }
});
