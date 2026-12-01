// One running box at a time: two would both write the save file and lose coins.
import fs from "node:fs";
import path from "node:path";
import { PID_FILE } from "./config.js";

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM"; // exists, just not ours to signal
  }
};

// pid of another live box, or 0.
export function runningPid(file = PID_FILE, self = process.pid) {
  try {
    const pid = Number(fs.readFileSync(file, "utf8"));
    return Number.isInteger(pid) && pid > 0 && pid !== self && alive(pid) ? pid : 0;
  } catch {
    return 0;
  }
}

export function claim(file = PID_FILE, self = process.pid) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, String(self));
}

export function release(file = PID_FILE, self = process.pid) {
  try {
    if (Number(fs.readFileSync(file, "utf8")) === self) fs.rmSync(file, { force: true });
  } catch {}
}
