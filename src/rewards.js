// Agent-time coins: 1 coin per full wall-clock minute that at least one agent
// is working while the box runs, capped per hour. Pure: the caller passes the clock.
import { AGENT_COINS } from "./config.js";

const MINUTE = 60000;
const HOUR = 3600000;

export const newAccrual = (now) => ({ last: now, workMs: 0, hourStart: now, hourCoins: 0 });

// Returns { acc, coins }: the next accrual state and the coins earned this step.
export function accrue(acc, working, now, { perMinute, maxPerHour, maxGapMs } = AGENT_COINS) {
  const dt = Math.min(Math.max(0, now - acc.last), maxGapMs);
  let { workMs, hourStart, hourCoins } = acc;
  if (now - hourStart >= HOUR) (hourStart = now), (hourCoins = 0);
  if (working) workMs += dt;
  const minutes = Math.floor(workMs / MINUTE);
  workMs -= minutes * MINUTE; // minutes past the cap are spent, not saved up
  const coins = Math.max(0, Math.min(minutes * perMinute, maxPerHour - hourCoins));
  return { acc: { last: now, workMs, hourStart, hourCoins: hourCoins + coins }, coins };
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const agentToast = (coins, agent) => `+${plural(coins, "coin")} while ${agent || "agent"} coded`;
