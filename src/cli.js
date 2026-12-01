// Command-line entry: `box`, `box open`, `box hooks [codex]`, `box hook [state] [agent]`.
import fs from "node:fs";
import { recordHook, readSession, hooksConfig, detectAgent, stateFor, STATES, AGENTS } from "./agent.js";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

const HELP = `pocket-box ${pkg.version} - tiny terminal games + pets to play while your agent works

usage:
  box                    play
  box open               open box in a pane beside this terminal (tmux, cmux, iTerm2, WezTerm, kitty, Terminal)
  box hooks              print Claude Code hooks to merge into ~/.claude/settings.json
  box hooks codex        print Codex hooks to merge into ~/.codex/hooks.json
  box hook               report agent status (called by those hooks; reads the hook JSON on stdin)
  box hook working|needs|idle [claude|codex]
                         set the status by hand (any tool can drive the box this way)
  box --version | --help
(skip the hooks if you installed the Claude Code / Codex plugin: it brings them)

status: hooks UserPromptSubmit, PreToolUse, PostToolUse -> working; PermissionRequest or an
AskUserQuestion tool -> needs you (bell + auto-pause); Stop -> done; SessionEnd -> gone.
Each agent session is tracked separately in ~/.pocket-box/agents/.`;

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

// Called by Claude Code / Codex hooks. Rules: print nothing to stdout (it could be
// read as a decision, and Codex rejects plain text from Stop hooks), never decide a
// permission, always exit 0, and finish fast.
async function hook(args) {
  try {
    let payload = {};
    try {
      payload = JSON.parse(await readStdin(STDIN_WAIT_MS)) || {};
    } catch {}
    // Old manual configs pass the state (`box hook working`); new ones let the event decide.
    const state = args.find((a) => STATES.includes(a)) || stateFor(payload, readSession(payload.session_id));
    if (state) {
      const agent = detectAgent(args.find((a) => AGENTS.includes(a)), payload);
      recordHook({ state, tool: String(payload.tool_name || ""), agent, session: payload.session_id });
    }
  } catch {}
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

export async function runCli([cmd, arg, ...rest]) {
  if (cmd === "hook") return hook([arg, ...rest].filter(Boolean));
  if (cmd === "hooks") return hooks(arg);
  if (cmd === "open") return (await import("./open.js")).openCli();
  if (cmd === "-v" || cmd === "--version") return console.log(pkg.version);
  if (cmd === "-h" || cmd === "--help" || cmd === "help") return console.log(HELP);
  const { startApp } = await import("./app.js");
  startApp();
}
