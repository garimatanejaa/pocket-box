// Command-line entry: `box`, `box open`, `box hooks [codex]`, `box hook working|idle [agent]`.
import fs from "node:fs";
import { writeAgent, hooksConfig, detectAgent } from "./agent.js";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const HELP = `pocket-box ${pkg.version} - tiny terminal games + pets to play while your agent works

usage:
  box                    play
  box open               open box in a pane beside this terminal (tmux, iTerm2, WezTerm, kitty, Terminal)
  box hooks              print Claude Code hooks to merge into ~/.claude/settings.json
  box hooks codex        print Codex hooks to merge into ~/.codex/hooks.json
  box hook working|idle  report agent status (called by those hooks)
(skip the hooks if you installed the Claude Code / Codex plugin: it brings them)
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

async function hook(arg, agentArg) {
  const state = arg === "idle" ? "idle" : "working";
  let payload = {};
  try {
    payload = JSON.parse(await readStdin(STDIN_WAIT_MS));
  } catch {}
  writeAgent(state, payload.tool_name || "", detectAgent(agentArg, payload));
  process.exit(0);
}

const HOOK_TARGETS = {
  claude: { agent: "", file: "~/.claude/settings.json" },
  codex: { agent: "codex", file: "~/.codex/hooks.json (then trust them with /hooks in Codex)" },
};

function hooks(target = "claude") {
  const t = HOOK_TARGETS[target] || HOOK_TARGETS.claude;
  console.log(JSON.stringify(hooksConfig(t.agent), null, 2));
  console.error(`\nMerge the above into ${t.file}. Needs \`box\` on your PATH.`);
  process.exit(0);
}

export async function runCli([cmd, arg, arg2]) {
  if (cmd === "hook") return hook(arg, arg2);
  if (cmd === "hooks") return hooks(arg);
  if (cmd === "open") return (await import("./open.js")).openCli();
  if (cmd === "-v" || cmd === "--version") return console.log(pkg.version);
  if (cmd === "-h" || cmd === "--help" || cmd === "help") return console.log(HELP);
  const { startApp } = await import("./app.js");
  startApp();
}
