// Game registry. Adding a game = write one module + add it here.
// Order sets the hotkeys: 1-9, then 0 for the 10th. Max 10 games.
import snake from "./snake.js";
import catchGame from "./catch.js";
import bricks from "./bricks.js";
import chess from "./chess/index.js";
import tetris from "./tetris.js";
import g2048 from "./g2048.js";
import mines from "./mines.js";
import memory from "./memory.js";
import flappy from "./flappy.js";
import pong from "./pong.js";

export const GAMES = [snake, catchGame, bricks, chess, tetris, g2048, mines, memory, flappy, pong];
