// npm run check — asserts on board geometry, message validation, reducer and mock FPGA rules.
import assert from 'node:assert/strict';
import { TRACK, HOME_PATHS, cellOf, movePath, boardCells } from '../src/game/boardLayout.js';
import { START_INDEX, PLAYERS, FINISH } from '../src/game/gameConstants.js';
import { isValidMessage } from '../src/services/hardwareService.js';
import { gameReducer, initialGameState } from '../src/hooks/useGameState.js';
import { MockHardwareService } from '../src/services/mockHardwareService.js';
import { parseFrames, snapshotMessages } from '../src/services/fpgaProtocol.js';

// Board: 52 unique track cells, each step moves to an adjacent (or diagonal-corner) cell, 72 arm cells total.
const keys = new Set(TRACK.map((c) => c.join(',')));
assert.equal(TRACK.length, 52);
assert.equal(keys.size, 52);
TRACK.forEach(([r, c], i) => {
  const [r2, c2] = TRACK[(i + 1) % 52];
  assert.ok(Math.abs(r - r2) <= 1 && Math.abs(c - c2) <= 1, `track gap at ${i}`);
});
assert.equal(boardCells().length, 72);
assert.deepEqual(TRACK[START_INDEX.green], [1, 8]);
assert.deepEqual(TRACK[START_INDEX.blue], [8, 13]);
assert.deepEqual(TRACK[START_INDEX.yellow], [13, 6]);
// Each player's last track cell (50) is next to the first cell of its home path.
for (const p of PLAYERS) {
  const [r, c] = cellOf(p, 50);
  const [hr, hc] = HOME_PATHS[p][0];
  assert.equal(Math.abs(r - hr) + Math.abs(c - hc), 1, `${p} home entry`);
}
assert.equal(movePath('red', 0, -1, 0).length, 2);
assert.equal(movePath('red', 0, 50, 56).length, 7);
assert.equal(movePath('red', 0, 30, -1).length, 2);

// Trust boundary.
assert.ok(isValidMessage({ type: 'DICE', player: 'red', value: 6 }));
assert.ok(!isValidMessage({ type: 'DICE', player: 'red', value: 7 }));
assert.ok(!isValidMessage({ type: 'MOVE', player: 'pink', token: 0, from: 0, to: 3 }));
assert.ok(!isValidMessage({ type: 'MOVE', player: 'red', token: 4, from: 0, to: 3 }));
assert.ok(!isValidMessage({ type: 'NOPE' }));

// Reducer.
let s = gameReducer(initialGameState, { type: 'MOVE', player: 'blue', token: 2, from: -1, to: 0 });
assert.equal(s.tokens.blue[2], 0);
s = gameReducer(s, { type: 'CAPTURE', player: 'blue', token: 2, by: 'red' });
assert.equal(s.tokens.blue[2], -1);
assert.equal(s.captures.red.made, 1);
assert.equal(s.captures.blue.lost, 1);

// Mock FPGA: every emitted message is valid, LFSR dice are in range, and a capture happens.
const mock = new MockHardwareService();
const seen = [];
mock.open = true;
mock.subscribe((m) => {
  assert.ok(m.type === 'LINK' || isValidMessage(m), JSON.stringify(m));
  seen.push(m);
});
for (let i = 0; i < 500; i++) {
  const v = mock.lfsrDice();
  assert.ok(v >= 1 && v <= 6);
}
mock.s.tokens.green[0] = 4; // green token on absolute cell 17
mock.s.tokens.red[0] = 11; // red token 6 cells behind it (abs 11)
mock.roll(6);
mock.move(0);
mock.timers.forEach(clearTimeout); // run pending captures synchronously instead
assert.equal(mock.s.tokens.green[0], -1);
assert.equal(mock.s.tokens.red[0], 17);
mock.s.tokens.red = [56, 56, 56, 53];
mock.s.phase = 'ROLL';
mock.roll(3);
mock.move(3);
assert.equal(mock.s.tokens.red[3], FINISH);
mock.disconnect();

// FPGA UART frames (layout in fpga/src/frame_tx.v): parse, reject corruption, and diff into UI messages.
const frame = ({ gid = 1, status = 1, cur = 0, dice = 0, valid = 0, sel = 4, win = 4, q = {} }) => {
  const f = [0xa5, gid, status, cur, dice, valid, sel, win, ...Array.from({ length: 16 }, (_, k) => q[k] ?? 0)];
  f.push(f.slice(1).reduce((a, b) => a ^ b, 0));
  return f;
};
const parse = (...frames) => parseFrames(Uint8Array.from(frames.flat())).snapshots;
const roll = frame({ status: 2, cur: 0, dice: 6, valid: 0b0011, q: { 0: 11, 5: 18 } }); // red token 1 at progress 10, green token 2 on the board
const pick = frame({ status: 2, cur: 0, dice: 6, valid: 0b0011, sel: 0, q: { 0: 11, 5: 18 } });
const moved = frame({ status: 1, cur: 0, q: { 0: 17 } }); // red moved 6, green token 2 sent home: one FPGA clock
const [a, b, c] = parse([0x00, 0x13], roll, pick, moved);
assert.equal(parse(roll.map((x, i) => (i === 9 ? x ^ 1 : x))).length, 0, 'bad checksum rejected');
const split = parseFrames(Uint8Array.from(roll.slice(0, 10)));
assert.equal(split.snapshots.length, 0);
assert.equal(split.rest.length, 10, 'partial frame kept for next chunk');
assert.deepEqual(a.tokens.red, [10, -1, -1, -1]);
assert.equal(a.tokens.green[1], 17);
const first = snapshotMessages(null, a);
assert.equal(first[0].type, 'STATE');
assert.deepEqual(first[0].moves, [{ token: 0, to: 16 }, { token: 1, to: 0 }]);
assert.deepEqual(snapshotMessages(a, b), [{ type: 'SELECT', player: 'red', token: 0 }]);
const after = snapshotMessages(b, c).map((m) => m.type);
assert.deepEqual(after, ['MOVE', 'CAPTURE', 'TURN', 'STATUS'], after.join());
assert.deepEqual(snapshotMessages(c, c), []);
assert.deepEqual(snapshotMessages(c, parse(frame({ gid: 2 }))[0]).map((m) => m.type), ['RESET', 'STATE']);
[...first, ...snapshotMessages(a, b), ...snapshotMessages(b, c)].forEach((m) => assert.ok(isValidMessage(m), JSON.stringify(m)));

console.log('selfcheck: all assertions passed');
