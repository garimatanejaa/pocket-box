// Coding-agent status: written by `box hook ...`, read by the running box.
import fs from "node:fs";
import { AGENT_FILE } from "./config.js";

const STALE_MS = 30 * 60000;
const FLASH_SECONDS = 15;

export function readAgent(file = AGENT_FILE, now = Date.now()) {
  try {
    const a = JSON.parse(fs.readFileSync(file, "utf8"));
    if (a.state === "working" && now - a.ts > STALE_MS) a.state = "idle";
    return a;
  } catch {
    return { state: "none" };
  }
}

export function writeAgent(state, tool, agent = "claude", file = AGENT_FILE, now = Date.now()) {
  const prev = readAgent(file, now);
  const working = state === "working";
  const since = working && prev.state === "working" ? prev.since : now;
  fs.writeFileSync(file, JSON.stringify({ state, since, ts: now, tool: working ? tool : "", agent }));
}

// Which agent fired the hook. Claude Code and Codex share one hooks.json format
// (and the same plugin), so tell them apart by what each one passes along.
export const AGENTS = ["claude", "codex"];
export function detectAgent(explicit, payload = {}, env = process.env) {
  if (AGENTS.includes(explicit)) return explicit;
  const transcript = String(payload.transcript_path || "");
  if (transcript.includes("/.codex/")) return "codex";
  if (transcript.includes("/.claude/")) return "claude";
  if (env.PLUGIN_ROOT) return "codex"; // Codex sets it for plugin hooks; Claude Code only sets CLAUDE_PLUGIN_ROOT
  return "claude";
}

// Same shape works in ~/.claude/settings.json and ~/.codex/hooks.json.
export const hooksConfig = (agent = "") => {
  const cmd = (s) => [{ hooks: [{ type: "command", command: `box hook ${s}${agent ? " " + agent : ""}` }] }];
  return { hooks: { UserPromptSubmit: cmd("working"), PreToolUse: cmd("working"), Stop: cmd("idle") } };
};

// Tracks status over time; poll() returns true exactly when work just finished.
export function createAgentWatcher(read = readAgent) {
  let agent = read();
  let flash = 0;
  return {
    poll() {
      const next = read();
      const finished = agent.state === "working" && next.state === "idle";
      if (flash > 0) flash--;
      if (finished) flash = FLASH_SECONDS;
      else if (next.state === "working") flash = 0;
      agent = next;
      return finished;
    },
    line(now = Date.now()) {
      const who = agent.agent || "claude";
      if (flash > 0) return `* ${who} is DONE - your turn! *`;
      if (agent.state === "working") {
        const s = Math.floor((now - agent.since) / 1000);
        const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        return `${who}: working ${clock}${agent.tool ? " > " + agent.tool : ""}`;
      }
      if (agent.state === "idle") return `${who}: idle`;
      return "agent: no hook (run: box hooks)";
    },
  };
}
