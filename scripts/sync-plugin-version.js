// Runs on `npm version`: copy package.json's version into the Claude Code plugin manifest,
// so package.json stays the only place a version is written by hand.
import fs from "node:fs";

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { version } = read("package.json");
const file = ".claude-plugin/plugin.json";
const plugin = read(file);
fs.writeFileSync(file, JSON.stringify({ ...plugin, version }, null, 2) + "\n");
console.log(`${file} -> ${version}`);
