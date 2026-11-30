// Pet rules (pure functions over the save state) and pet sprites.
import { PETS } from "./config.js";
import { pick } from "./util.js";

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

const FACE = { happy: "^.^", ok: "o.o", sad: "T.T" };
const ART = {
  cat: (e) => ["/\\_/\\", `(${e})`, "> ^ <"],
  blob: (e) => [" ___ ", `(${e})`, " ``` "],
  bird: (e) => [" ,_, ", `(${e})>`, ' /"\\ '],
  frog: (e) => [" @ @ ", `(${e})`, " /_\\ "],
};

export function sprite(p, blink) {
  const mood = moodOf(p);
  const e = blink && mood !== "sad" ? "-.-" : FACE[mood];
  const stage = stageOf(p);
  if (stage === 0) return ["", `(${e})`, ""];
  const art = ART[p.type](e);
  if (stage === 2) art[0] = "*" + art[0].trim() + "*";
  return art;
}
