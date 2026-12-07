/*
 * Decoder for the FPGA's UART output (fpga/src/frame_tx.v), 115200 8N1.
 * The FPGA streams 25-byte snapshots of the whole game back to back:
 *   [0]      0xA5 sync (every other byte is < 0x80)
 *   [1]      game id, changes on every reset
 *   [2]      status 0 IDLE, 1 ROLL, 2 MOVE, 3 GAME_OVER
 *   [3]      current player 0..3   [4] dice, 0 = not rolled yet
 *   [5]      valid-move mask, bit i = token i
 *   [6]      previewed token 0..3, 4 = none   [7] winner 0..3, 4 = none
 *   [8..23]  16 token positions, player-major, as progress + 1 (0 = yard)
 *   [24]     XOR of bytes 1..23
 * The PC sends one byte back: 'R' resets the game.
 * Snapshots are turned into the same messages the mock emits, by comparing each one with the previous.
 */
import { PLAYERS, YARD } from '../game/gameConstants.js';

export const FRAME_LEN = 25;
export const SYNC = 0xa5;
export const RESET_BYTE = 0x52; // 'R'
const STATUS_CODES = ['IDLE', 'ROLL', 'MOVE', 'GAME_OVER'];

/** Splits a byte stream into checked snapshots. `rest` holds an unfinished frame for the next chunk. */
export function parseFrames(bytes) {
  const snapshots = [];
  let i = 0;
  while (i + FRAME_LEN <= bytes.length) {
    if (bytes[i] !== SYNC) {
      i++;
      continue;
    }
    const f = bytes.subarray(i, i + FRAME_LEN);
    let x = 0;
    for (let k = 1; k < 24; k++) x ^= f[k];
    if (x !== f[24]) {
      i++;
      continue;
    }
    snapshots.push({
      gameId: f[1],
      status: STATUS_CODES[f[2]],
      current: PLAYERS[f[3]],
      dice: f[4],
      valid: f[5],
      selected: f[6] < 4 ? f[6] : null,
      winner: f[7] < 4 ? PLAYERS[f[7]] : null,
      tokens: Object.fromEntries(PLAYERS.map((p, pi) => [p, [0, 1, 2, 3].map((t) => f[8 + 4 * pi + t] - 1)])),
    });
    i += FRAME_LEN;
  }
  return { snapshots, rest: bytes.slice(i) };
}

const movesOf = (s) =>
  [0, 1, 2, 3]
    .filter((t) => (s.valid >> t) & 1)
    .map((token) => {
      const p = s.tokens[s.current][token];
      return { token, to: p === YARD ? 0 : p + s.dice };
    });

export const stateMessage = (s) => ({
  type: 'STATE',
  status: s.status,
  currentPlayer: s.current,
  dice: s.dice || null,
  tokens: s.tokens,
  moves: movesOf(s),
  winner: s.winner,
  selected: s.selected,
});

/** Messages that take the UI from snapshot `prev` to snapshot `s`. Empty when nothing changed. */
export function snapshotMessages(prev, s) {
  if (!prev) return [stateMessage(s)];
  if (prev.gameId !== s.gameId) return [{ type: 'RESET' }, stateMessage(s)];
  const out = [];
  const mover = prev.current; // a move, its captures and the turn change land in one FPGA clock
  const changed = (p, fn) =>
    s.tokens[p].forEach((to, token) => {
      const from = prev.tokens[p][token];
      if (to !== from) fn(to, from, token);
    });
  changed(mover, (to, from, token) => out.push({ type: 'MOVE', player: mover, token, from, to }));
  PLAYERS.filter((p) => p !== mover).forEach((p) =>
    changed(p, (to, _from, token) => to === YARD && out.push({ type: 'CAPTURE', player: p, token, by: mover }))
  );
  if (s.winner && !prev.winner) out.push({ type: 'WIN', player: s.winner });
  if ((prev.dice && !s.dice) || prev.current !== s.current) out.push({ type: 'TURN', player: s.current });
  if (s.dice && !prev.dice) {
    out.push({ type: 'DICE', player: s.current, value: s.dice });
    out.push({ type: 'VALID_MOVES', player: s.current, moves: movesOf(s) });
  }
  if (s.selected !== null && s.selected !== prev.selected) out.push({ type: 'SELECT', player: s.current, token: s.selected });
  if (s.status !== prev.status) out.push({ type: 'STATUS', status: s.status });
  return out;
}
