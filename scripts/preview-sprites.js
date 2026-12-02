#!/usr/bin/env node
// Prints every pet sprite and menu icon using half-block characters and
// validates their dimensions. Exits non-zero on any malformed sprite.
//
//   node scripts/preview-sprites.js
import { SPRITES, ICONS } from '../src/sprites.js';

const STAGE_SIZE = {
  baby: [12, 8],
  teen: [16, 10],
  adult: [20, 12],
};
const FRAMES = ['idle', 'idle2', 'happy', 'sad', 'eat'];
const ICON_SIZE = [8, 4];
const ICON_NAMES = ['feed', 'play', 'stats', 'adopt'];

const errors = [];

function check(label, rows, [w, h]) {
  if (!Array.isArray(rows)) {
    errors.push(`${label}: missing or not an array`);
    return false;
  }
  let ok = true;
  if (rows.length !== h) {
    errors.push(`${label}: expected ${h} rows, got ${rows.length}`);
    ok = false;
  }
  rows.forEach((row, i) => {
    if (typeof row !== 'string') {
      errors.push(`${label}: row ${i} is not a string`);
      ok = false;
      return;
    }
    if (row.length !== w) {
      errors.push(`${label}: row ${i} has width ${row.length}, expected ${w}`);
      ok = false;
    }
    const bad = row.replace(/[#.]/g, '');
    if (bad) {
      errors.push(`${label}: row ${i} contains invalid char(s) ${JSON.stringify(bad)}`);
      ok = false;
    }
  });
  return ok;
}

// Text row r shows pixel rows 2r (top) and 2r+1 (bottom).
function render(rows) {
  const out = [];
  for (let r = 0; r < rows.length; r += 2) {
    const top = rows[r];
    const bot = rows[r + 1] || '';
    let line = '';
    for (let c = 0; c < top.length; c++) {
      const t = top[c] === '#';
      const b = bot[c] === '#';
      line += t && b ? '█' : t ? '▀' : b ? '▄' : ' ';
    }
    out.push(line);
  }
  return out;
}

// Print frames side by side with labels.
function printRow(items, width) {
  const gap = '   ';
  const pad = (s) => s.padEnd(width);
  console.log(items.map((it) => pad(it.label)).join(gap));
  const rendered = items.map((it) => (it.valid ? render(it.rows) : ['(invalid)']));
  const n = Math.max(...rendered.map((r) => r.length));
  for (let i = 0; i < n; i++) {
    console.log(rendered.map((r) => pad(r[i] || '')).join(gap));
  }
  console.log();
}

for (const [pet, stages] of Object.entries(SPRITES)) {
  for (const [stage, size] of Object.entries(STAGE_SIZE)) {
    const frames = stages?.[stage];
    console.log(`== ${pet} / ${stage} (${size[0]}x${size[1]}) ==`);
    if (!frames) {
      errors.push(`${pet}.${stage}: missing stage`);
      continue;
    }
    const items = FRAMES.map((f) => {
      const rows = frames[f];
      return { label: f, rows, valid: check(`${pet}.${stage}.${f}`, rows, size) };
    });
    printRow(items, Math.max(size[0], 6));
  }
}

console.log('== icons (8x4) ==');
printRow(
  ICON_NAMES.map((name) => ({
    label: name,
    rows: ICONS[name],
    valid: check(`icon.${name}`, ICONS[name], ICON_SIZE),
  })),
  8,
);

if (errors.length) {
  console.error(`\n${errors.length} sprite error(s):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('All sprites valid.');
