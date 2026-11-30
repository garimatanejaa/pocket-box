#!/usr/bin/env node
// pocket-box: tiny Nokia-style games + pets you feed with coins you win.
// Play in a small terminal pane while your coding agent works.
import { runCli } from "../src/cli.js";

await runCli(process.argv.slice(2));
