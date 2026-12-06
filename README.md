# pocket-box

Tiny Nokia-style games + pets you feed with the coins you win, in a small terminal pane (~36x16).
Also shows what your coding agents are doing (several at once), pauses your game when one needs you,
and pays you coins for the time they spend working. Zero dependencies.

![pocket-box: pets on the home screen, and Tetris, with Claude's status on the bottom line](https://raw.githubusercontent.com/garimatanejaa/pocket-box/main/assets/preview.svg)

## Install

**In Claude Code**: plays in a pane beside Claude, and the box shows when Claude is working or done:

    /plugin marketplace add garimatanejaa/pocket-box
    /plugin install pocket-box@pocket-box

then type `/pocket-box:box`.

**In Codex**: the same plugin works there too:

    codex plugin marketplace add garimatanejaa/pocket-box
    codex plugin add pocket-box@pocket-box

Then in Codex run `/hooks` once and trust pocket-box's hooks (Codex asks you to approve every new hook),
and type `$` and pick `pocket-box:box`, or just ask "open pocket-box". The box then shows `codex: working…`.

**In any terminal:**

    brew install garimatanejaa/tap/pocket-box    # macOS / Linux
    npm install -g pocket-box                     # anywhere with Node 18+
    npx pocket-box                                # try it without installing

Then run `box` (or `pocket-box`).

From a clone: `node bin/box.js`, and `npm test` runs the unit tests + a random-input fuzz of every game.

## Playing

Pet screen: `1`-`9` play a game · `g` game list with high scores · `t` stats · `f` feed (1 coin) ·
`n` adopt (15) · `←/→` pick pet · `q` quit. In any game: `q` back (coins are paid out), `r` replay when over.

**Stats** (`t` on the pet screen or in the game list): plays, play time, best score and coins per game
(`↑/↓` scroll), total play time (and how much of it an agent was working), coins from games vs. agents.
Settings live there too: `a` auto-pause when an agent needs you (on), `b` bell (on), `c` colour theme
(nokia, amber, ice, berry, paper, night), `w` water reminder (off, 15, 30, 45, 60, 90 min).
Saved in `~/.pocket-box.json`.

**Alerts**: when an agent needs you (or the water timer fires) the game pauses, the whole LCD blinks with a
banner, the bell repeats every 5s, and the terminal title/notification say so. Any key dismisses it.
The water timer counts while the box is open.

**Agent coins**: while the box is open you get 1 coin per full minute that at least one agent is working
(wall-clock, not per agent; max 30 an hour). The pet screen tells you: `+6 coins while claude coded`.

| # | Game        | Keys                                                        | Coins                    |
|---|-------------|-------------------------------------------------------------|--------------------------|
| 1 | Snake       | arrows/wasd/hjkl, `p`/space pause                           | 1 per food               |
| 2 | Catch       | ←/→ grab `o`, dodge `X`                                     | 1 per treat              |
| 3 | Bricks      | ←/→ paddle                                                  | 1 per brick              |
| 4 | Chess       | arrows cursor, enter pick/move, `c` cancel, `+/-` level 1-5, castling | win 10 · draw 3 · loss 1 |
| 5 | Tetris      | ←/→ move, ↑/`x` rotate, ↓ soft drop, space hard drop, `p` pause | 1 per line           |
| 6 | 2048        | arrows slide                                                | 1 per 200 points         |
| 7 | Minesweeper | arrows, enter open (on a number: chord), `f` flag           | win 10, else 1 per 10 cells |
| 8 | Memory      | arrows, enter flip                                          | 1 per 3 points (3/pair − misses) |
| 9 | Flappy      | ↑/space flap, `p` pause                                     | 1 per pipe               |
| 0 | Pong        | arrows/wasd/hjkl, `p`/space pause                           | win 10 · loss 1          |

Chess: you are White. No castling or en passant; pawns promote to queens.

## Inside Claude Code: `/pocket-box:box`

After installing the plugin (see Install), type `/pocket-box:box` in Claude Code. It opens the box in a pane beside Claude
(tmux, cmux, iTerm2, WezTerm and kitty split; elsewhere on macOS it opens a small Terminal window).
Only one box runs at a time: `box open` again just tells you it is already open.
The plugin also installs the status hooks below for you. No `box hooks` merging needed, and no brew/npm install
either (it only needs Node). Outside Claude Code, `box open` does the same split.

## See your agents working (bottom lines of the box)

Already on if you use the plugin (Claude Code or Codex). Otherwise:

    box hooks             # Claude Code: merge into ~/.claude/settings.json
    box hooks codex       # Codex: merge into ~/.codex/hooks.json, then trust them with /hooks

Two lines under the box show the most urgent agent sessions first:

    codex: needs you! > shell
    claude: working 2:41 > Bash

When an agent **needs you** (asks permission, or asks you a question) the box rings the bell, flashes
`* codex needs you! *` and pauses your game (if it can be paused; it never unpauses by itself).
When one stops it rings and flashes `* claude is DONE - your turn! *`. With more than two busy
sessions you see the top one and `+2 more`.

| Hook event          | Status                                            |
|---------------------|---------------------------------------------------|
| `UserPromptSubmit`  | working                                           |
| `PreToolUse`        | working (`AskUserQuestion`: needs you)            |
| `PostToolUse`       | working (you answered: the tool ran)              |
| `PermissionRequest` | needs you                                         |
| `Stop`              | done, then idle                                   |
| `SessionEnd`        | session removed                                   |

Only events both Claude Code and Codex have, since they share the plugin's `hooks/hooks.json`. Every
event runs the same `box hook`, which reads the event from the hook's JSON. It never prints anything or
makes a permission decision, and always exits 0. Each session gets its own file in
`~/.pocket-box/agents/` (a "working" session silent for 30 min counts as idle; files untouched for 6 h are deleted).

Any other tool can drive it too: `box hook working|needs|idle [claude|codex]` (pipe `{"session_id": "…"}`
on stdin to keep several apart). Older `box hook working` / `box hook idle` configs keep working.

## Code layout

    bin/box.js            entry → src/cli.js (box | box hooks | box hook …)
    src/app.js            composition root: wires store, engine, scenes, terminal
    src/engine.js         scene loop (tick / key / render / footer)
    src/session.js        wraps any game: pause, game-over banner, replay, payout
    src/scenes/           hub (pets), menu (game list), stats (+ settings)
    src/games/            one module per game + index.js registry
    src/store.js          save file (coins, high scores, pets, stats, settings), versioned + migrated
    src/pets.js           pet rules and sprites
    src/agent.js          coding-agent status: hook event table, session files, status lines
    src/rewards.js        agent-time coins (pure, clock passed in)
    src/screen.js         grid drawing + LCD frame
    src/keys.js           key parsing and meaning (dirOf, isConfirm, moveCursor…)
    src/config.js         sizes, paths, economy numbers
    scripts/make-preview.js  renders assets/preview.svg from the real game screens (npm run preview)
    src/open.js           `box open`: split a pane in tmux / cmux / iTerm2 / WezTerm / kitty / Terminal
    src/instance.js       one running box at a time (pid file)
    .claude-plugin/       Claude Code plugin + marketplace manifests (this repo is both)
    skills/box/SKILL.md   the /pocket-box:box command
    hooks/hooks.json      hooks shipped with the plugin (Claude Code and Codex)

### Adding a game

Write `src/games/<name>.js` exporting `{ id, name, hint, pauseKeys?, create }` and add it to
`src/games/index.js`. `create()` returns `{ score, over, ms?, coins?, title?, tick?(), key(k), render(grid), status() }`.
Pause, game-over, replay, payout and high scores are handled for you; the fuzz test picks the new game up automatically.
