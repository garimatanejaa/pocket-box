// Command-line entry: `box`, `box hooks`, `box hook working|idle`.
import fs from "node:fs";
import { writeAgent, hooksConfig } from "./agent.js";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const HELP = `pocket-box ${pkg.version} - tiny terminal games + pets to play while your agent works

usage:
  box                    play
  box open               open box in a pane beside this terminal (tmux, iTerm2, WezTerm, kitty, Terminal)
  box hooks              print Claude Code hooks to merge into ~/.claude/settings.json
  box hook working|idle  report agent status (called by those hooks)
  box --version | --help`;

const STDIN_WAIT_MS = 300; // hooks must never hang the agent

function readStdin(maxMs) {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let raw = "";
    const done = () => resolve(raw);
    setTimeout(done, maxMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (raw += c));
    process.stdin.on("end", done);
  });
}

async function hook(arg) {
  const state = arg === "idle" ? "idle" : "working";
  let tool = "";
  if (state === "working") {
    try {
      tool = JSON.parse(await readStdin(STDIN_WAIT_MS)).tool_name || "";
    } catch {}
  }
  writeAgent(state, tool);
  process.exit(0);
}

function hooks() {
  console.log(JSON.stringify(hooksConfig(), null, 2));
  console.error("\nMerge the above into ~/.claude/settings.json (needs `box` on your PATH: bun link).");
  process.exit(0);
}

export async function runCli([cmd, arg]) {
  if (cmd === "hook") return hook(arg);
  if (cmd === "hooks") return hooks();
  if (cmd === "open") return (await import("./open.js")).openCli();
  if (cmd === "-v" || cmd === "--version") return console.log(pkg.version);
  if (cmd === "-h" || cmd === "--help" || cmd === "help") return console.log(HELP);
  const { startApp } = await import("./app.js");
  startApp();
}
