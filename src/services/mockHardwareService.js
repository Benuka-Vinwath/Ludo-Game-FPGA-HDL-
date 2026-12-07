/*
 * MOCK FPGA — stands in for the board during frontend development.
 * It emits the same messages a real FPGA (via the serial bridge) would, and simulates the hardware's
 * rule logic only so the demo can run. The UI never calls this logic; it only reads the messages.
 * Dice come from a 16-bit LFSR, the same technique the FPGA uses, not from Math.random().
 */
import {
  PLAYERS, STATUS, START_INDEX, SAFE_TRACK, TRACK_LENGTH, YARD, LAST_TRACK, FINISH, STEP_SECONDS, freshTokens,
} from '../game/gameConstants.js';

const HEARTBEAT_MS = 1000;
const bonusRoll = (dice) => dice === 1 || dice === 6; // same rules as fpga/src/ludo_fsm.v: unlock and roll again

export class MockHardwareService {
  constructor() {
    this.listeners = new Set();
    this.timers = new Set();
    this.open = false;
    this.streaming = true;
    this.autoTimer = null;
    this.lfsr = (Date.now() & 0xffff) || 0xace1;
    this.s = this.freshState();
    const d = (fn) => fn.bind(this);
    this.dev = {
      roll: d(this.roll),
      move: d(this.move),
      setTurn: d(this.setTurn),
      setStatus: d(this.setStatus),
      declareWinner: d(this.declareWinner),
      loadEndgame: d(this.loadEndgame),
      reset: d(this.reset),
      setAuto: d(this.setAuto),
      setStreaming: d(this.setStreaming),
      isAuto: () => this.autoTimer !== null,
      isStreaming: () => this.streaming,
    };
  }

  freshState() {
    return { tokens: freshTokens(), current: 'red', dice: null, phase: STATUS.ROLL, moves: [], winner: null };
  }

  // ---- transport ---------------------------------------------------------
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(msg) {
    if (this.open || msg.type === 'LINK') this.listeners.forEach((fn) => fn(msg));
  }

  later(ms, fn) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  connect() {
    if (this.open) return;
    this.emit({ type: 'LINK', status: 'connecting' });
    this.later(700, () => {
      this.open = true;
      this.emit({ type: 'LINK', status: 'open', board: 'Mock FPGA (simulated)' });
      this.emitState();
      this.heartbeat = setInterval(() => this.streaming && this.emit({ type: 'HEARTBEAT' }), HEARTBEAT_MS);
    });
  }

  disconnect() {
    this.setAuto(false);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    clearInterval(this.heartbeat);
    this.open = false;
    this.emit({ type: 'LINK', status: 'closed' });
  }

  send(cmd) {
    if (cmd?.type === 'RESET') this.reset();
    if (cmd?.type === 'GET_STATE') this.emitState();
  }

  emitState() {
    const s = this.s;
    this.emit({
      type: 'STATE', status: s.phase, currentPlayer: s.current, dice: s.dice,
      tokens: s.tokens, moves: s.moves, winner: s.winner,
    });
  }

  // ---- simulated FPGA logic ----------------------------------------------
  lfsrDice() {
    // Hardware free-runs the LFSR every clock and samples it on the button press;
    // emulate that by clocking a press-time-dependent number of steps.
    let v;
    let steps = 8 + (Date.now() % 64);
    do {
      const lsb = this.lfsr & 1;
      this.lfsr >>= 1;
      if (lsb) this.lfsr ^= 0xb400;
      v = this.lfsr & 7;
    } while (--steps > 0 || v === 0 || v === 7);
    return v;
  }

  roll(forced) {
    const s = this.s;
    if (s.phase !== STATUS.ROLL) return;
    s.dice = forced ?? this.lfsrDice();
    this.emit({ type: 'DICE', player: s.current, value: s.dice });
    s.moves = s.tokens[s.current]
      .map((p, token) => {
        if (p === YARD) return bonusRoll(s.dice) ? { token, to: 0 } : null;
        return p + s.dice <= FINISH && p !== FINISH ? { token, to: p + s.dice } : null;
      })
      .filter(Boolean);
    this.emit({ type: 'VALID_MOVES', player: s.current, moves: s.moves });
    if (s.moves.length) {
      s.phase = STATUS.MOVE;
      this.emit({ type: 'STATUS', status: s.phase });
    } else {
      s.phase = 'WAIT';
      this.later(1300, () => this.nextTurn(bonusRoll(s.dice)));
    }
  }

  move(token) {
    const s = this.s;
    const m = s.moves.find((x) => x.token === token);
    if (s.phase !== STATUS.MOVE || !m) return;
    const player = s.current;
    const from = s.tokens[player][token];
    s.tokens[player][token] = m.to;
    s.moves = [];
    s.phase = 'WAIT';
    this.emit({ type: 'MOVE', player, token, from, to: m.to });

    // Captures are reported once the mover's animation has landed.
    const travel = (m.to - Math.max(from, 0) + 1) * STEP_SECONDS * 1000;
    if (m.to <= LAST_TRACK) {
      const abs = (START_INDEX[player] + m.to) % TRACK_LENGTH;
      if (!SAFE_TRACK.includes(abs)) {
        for (const q of PLAYERS) {
          if (q === player) continue;
          s.tokens[q].forEach((p, j) => {
            if (p >= 0 && p <= LAST_TRACK && (START_INDEX[q] + p) % TRACK_LENGTH === abs) {
              s.tokens[q][j] = YARD;
              this.later(travel, () => this.emit({ type: 'CAPTURE', player: q, token: j, by: player }));
            }
          });
        }
      }
    }

    if (s.tokens[player].every((p) => p === FINISH)) {
      this.later(travel, () => this.declareWinner(player));
      return;
    }
    this.later(travel + 250, () => this.nextTurn(bonusRoll(s.dice)));
  }

  nextTurn(bonus) {
    const s = this.s;
    if (s.phase === STATUS.GAME_OVER) return;
    if (!bonus) s.current = PLAYERS[(PLAYERS.indexOf(s.current) + 1) % PLAYERS.length];
    s.phase = STATUS.ROLL;
    s.moves = [];
    this.emit({ type: 'TURN', player: s.current });
    this.emit({ type: 'STATUS', status: s.phase });
  }

  // ---- developer overrides -------------------------------------------------
  setTurn(player) {
    this.s.phase = STATUS.MOVE; // lets nextTurn run even mid-move
    this.s.current = player;
    this.nextTurn(true);
  }

  setStatus(status) {
    this.s.phase = status;
    this.emit({ type: 'STATUS', status });
  }

  declareWinner(player) {
    this.setAuto(false);
    this.s.winner = player;
    this.s.phase = STATUS.GAME_OVER;
    this.emit({ type: 'WIN', player });
    this.emit({ type: 'STATUS', status: STATUS.GAME_OVER });
  }

  loadEndgame() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.s = this.freshState();
    this.s.tokens = { red: [56, 56, 56, 50], green: [40, 12, YARD, 55], blue: [30, 22, 5, YARD], yellow: [47, 18, YARD, YARD] };
    this.emitState();
  }

  reset() {
    this.setAuto(false);
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    this.s = this.freshState();
    this.emit({ type: 'RESET' });
    this.emit({ type: 'TURN', player: this.s.current });
    this.emit({ type: 'STATUS', status: this.s.phase });
  }

  setStreaming(on) {
    this.streaming = on;
  }

  setAuto(on) {
    clearInterval(this.autoTimer);
    this.autoTimer = null;
    if (!on) return;
    this.autoTimer = setInterval(() => {
      const s = this.s;
      if (s.phase === STATUS.ROLL) this.roll();
      else if (s.phase === STATUS.MOVE) {
        const best = s.moves.find((m) => m.to === FINISH) ?? s.moves.reduce((a, b) => (b.to > a.to ? b : a));
        this.move(best.token);
      }
    }, 1100);
  }
}
