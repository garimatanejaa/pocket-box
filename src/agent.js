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

export function writeAgent(state, tool, file = AGENT_FILE, now = Date.now()) {
  const prev = readAgent(file, now);
  const working = state === "working";
  const since = working && prev.state === "working" ? prev.since : now;
  fs.writeFileSync(file, JSON.stringify({ state, since, ts: now, tool: working ? tool : "" }));
}

export const hooksConfig = () => {
  const cmd = (s) => [{ hooks: [{ type: "command", command: `box hook ${s}` }] }];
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
      if (flash > 0) return "* claude is DONE - your turn! *";
      if (agent.state === "working") {
        const s = Math.floor((now - agent.since) / 1000);
        const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
        return `claude: working ${clock}${agent.tool ? " > " + agent.tool : ""}`;
      }
      if (agent.state === "idle") return "claude: idle";
      return "claude: no hook (run: box hooks)";
    },
  };
}
