// `box open`: start pocket-box in a pane beside the current terminal (unless one is already running).
// Each strategy says whether it applies to this terminal and how to launch.
// Returns immediately; the game runs in the new pane, not in this process.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { IW, IH } from "./config.js";
import { runningPid } from "./instance.js";

const COLS = IW + 4; // box + border + margin
const ROWS = IH + 6; // box + border + footer + status line

const BOX = fileURLToPath(new URL("../bin/box.js", import.meta.url));
const shq = (s) => `'${String(s).replace(/'/g, `'\\''`)}'`; // POSIX shell quote
const asq = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`; // AppleScript string
const argv = [process.execPath, BOX];
const shellCmd = "exec " + argv.map(shq).join(" "); // exec: pane closes when you quit

const run = (cmd, args) => spawnSync(cmd, args, { stdio: "ignore", timeout: 10000 }).status === 0;
const osa = (script) => run("osascript", ["-e", script]);
const env = process.env;

const STRATEGIES = [
  {
    name: "tmux",
    applies: () => env.TMUX,
    launch: () => run("tmux", ["split-window", "-h", "-l", String(COLS), ...argv]),
  },
  {
    // cmux (Ghostty-based, TERM_PROGRAM=ghostty): split the surface the agent runs in.
    name: "cmux",
    applies: () => env.CMUX_SURFACE_ID,
    launch: () => run(env.CMUX_BUNDLED_CLI_PATH || "cmux", ["new-split", "right", "--surface", env.CMUX_SURFACE_ID, "--command", shellCmd]),
  },
  {
    name: "WezTerm",
    applies: () => env.WEZTERM_PANE,
    launch: () => run("wezterm", ["cli", "split-pane", "--right", "--cells", String(COLS), "--", ...argv]),
  },
  {
    name: "kitty",
    applies: () => env.KITTY_WINDOW_ID,
    launch: () => run("kitty", ["@", "launch", "--location=vsplit", ...argv]),
  },
  {
    name: "iTerm2",
    applies: () => env.TERM_PROGRAM === "iTerm.app",
    launch: () =>
      osa(`tell application "iTerm2"
             tell current session of current window to set s to (split vertically with default profile)
             tell s to write text ${asq(shellCmd)}
           end tell`),
  },
  {
    // Fallback on macOS (Terminal.app, Ghostty, VS Code...): a small Terminal window.
    name: "Terminal",
    applies: () => process.platform === "darwin",
    launch: () =>
      osa(`tell application "Terminal"
             activate
             set t to do script ${asq(shellCmd)}
             try
               set number of columns of t to ${COLS}
               set number of rows of t to ${ROWS}
             end try
           end tell`),
  },
];

export function openPane() {
  for (const s of STRATEGIES) {
    if (!s.applies()) continue;
    if (s.launch()) return { ok: true, where: s.name };
  }
  return { ok: false };
}

export function openCli() {
  const pid = runningPid();
  if (pid) return console.log(`pocket-box is already open (pid ${pid}); switch to its pane.`);
  const r = openPane();
  console.log(
    r.ok
      ? `pocket-box opened (${r.where}). Play while Claude works; q quits.`
      : "Couldn't open a pane automatically here. Run `box` in another terminal pane."
  );
}
