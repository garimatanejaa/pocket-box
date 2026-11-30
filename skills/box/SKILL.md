---
name: box
description: Open pocket-box (tiny terminal games and pets) in a pane beside your coding agent. Use only when the user asks to open pocket-box or play a game.
disable-model-invocation: true
allowed-tools: Bash(node ${CLAUDE_PLUGIN_ROOT}/bin/box.js open)
---

!`node ${CLAUDE_PLUGIN_ROOT}/bin/box.js open`

If the line above is a result such as "pocket-box opened", repeat it to the user in one short sentence and stop.

If it still shows a command instead (your agent doesn't run it for you, as in Codex), run it yourself once:
`node <plugin root>/bin/box.js open`, where `<plugin root>` is two folders above this SKILL.md.
It opens a terminal pane, so it may need to run outside the sandbox. Then report its one-line output and stop.
