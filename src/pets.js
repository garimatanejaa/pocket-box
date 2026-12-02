// Pet rules (pure functions over the save state) and pet sprites.
import { PETS } from "./config.js";
import { pick } from "./util.js";
import { SPRITES } from "./sprites.js";

const DECAY_MS = PETS.decayMinutes * 60000;

export function newPet(pets, now = Date.now()) {
  const owned = new Set(pets.map((p) => p.type));
  const usedNames = new Set(pets.map((p) => p.name));
  const freeTypes = PETS.types.filter((t) => !owned.has(t));
  const freeNames = PETS.names.filter((n) => !usedNames.has(n));
  return {
    type: pick(freeTypes.length ? freeTypes : PETS.types),
    name: freeNames.length ? pick(freeNames) : "Pet",
    full: 70,
    xp: 0,
    t: now,
  };
}

export function decay(pets, now = Date.now()) {
  for (const p of pets) {
    const lost = Math.floor((now - p.t) / DECAY_MS);
    if (lost > 0) {
      p.full = Math.max(0, p.full - lost);
      p.t += lost * DECAY_MS;
    }
  }
}

export const stageOf = (p) => (p.xp >= 20 ? 2 : p.xp >= 5 ? 1 : 0);
export const moodOf = (p) => (p.full >= 60 ? "happy" : p.full >= 25 ? "ok" : "sad");

// Each action mutates state and returns a message for the player.
export function feed(state, i, now = Date.now()) {
  const p = state.pets[i];
  if (p.full >= 95) return `${p.name} is stuffed!`;
  if (state.coins < PETS.feedCost) return "no coins - go play!";
  state.coins -= PETS.feedCost;
  p.full = Math.min(100, p.full + PETS.feedAmount);
  p.t = now;
  const before = stageOf(p);
  p.xp++;
  return stageOf(p) > before ? `${p.name} grew up!` : `${p.name}: nom nom`;
}

export function adopt(state, now = Date.now()) {
  if (state.pets.length >= PETS.max) return `box is full (${PETS.max} pets)`;
  if (state.coins < PETS.adoptCost) return `adopt costs ${PETS.adoptCost} coins`;
  state.coins -= PETS.adoptCost;
  const p = newPet(state.pets, now);
  state.pets.push(p);
  return `welcome ${p.name}!`;
}

// ---------- sprites ----------
// Pixel art lives in sprites.js ('#'/'.' rows, 1 pixel per column, 2 pixel rows per text row).
export const SPRITE_W = 20; // widest sprite (adult), in cells
export const SPRITE_ROWS = 6; // tallest sprite (adult), in text rows
const STAGES = ["baby", "teen", "adult"];

export function pixelsToRows(px) {
  const rows = [];
  for (let r = 0; r < px.length; r += 2) {
    let line = "";
    for (let c = 0; c < px[r].length; c++) {
      const top = px[r][c] === "#";
      const bot = px[r + 1]?.[c] === "#";
      line += top && bot ? "█" : top ? "▀" : bot ? "▄" : " ";
    }
    rows.push(line);
  }
  return rows;
}

// Which frame to draw: an explicit state ("happy", "sad", "eat"), else mood + a 2-frame idle wiggle.
export function frameName(p, tick = 0, state) {
  if (state) return state;
  if (moodOf(p) === "sad") return "sad";
  return tick % 2 ? "idle2" : "idle";
}

// Text rows for a pet, bottom-aligned in SPRITE_ROWS rows so pets of every age stand on the same ground.
export function spriteRows(p, tick = 0, state) {
  const art = SPRITES[p.type]?.[STAGES[stageOf(p)]] ?? SPRITES.cat.baby;
  const rows = pixelsToRows(art[frameName(p, tick, state)] ?? art.idle);
  return [...Array(Math.max(0, SPRITE_ROWS - rows.length)).fill(""), ...rows];
}
