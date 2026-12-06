/*
 * Hardware communication layer.
 *
 * A browser cannot read FPGA pins. The real path is:
 *   FPGA --UART--> USB-serial --> bridge process on the PC --WebSocket--> this app
 * The bridge turns the FPGA's UART frames into the JSON messages below (one per WebSocket message).
 *
 * Every service (mock or real) has the same interface:
 *   subscribe(fn) -> unsubscribe     fn receives every message
 *   connect() / disconnect()
 *   send(command)                    e.g. { type: 'RESET' } or { type: 'GET_STATE' }
 *   dev                              only on the mock: developer simulation controls
 *
 * Link messages (from the transport, not the FPGA):
 *   { type: 'LINK', status: 'connecting' | 'open' | 'closed', board?: string }
 *
 * Game messages (from the FPGA, the single source of truth):
 *   { type: 'STATE', status, currentPlayer, dice, tokens: { red: [p,p,p,p], ... }, moves, winner }
 *   { type: 'DICE', player, value }                  value 1..6
 *   { type: 'TURN', player }
 *   { type: 'VALID_MOVES', player, moves: [{ token, to }] }
 *   { type: 'MOVE', player, token, from, to }
 *   { type: 'CAPTURE', player, token, by }           player's token was sent back to its yard
 *   { type: 'STATUS', status }                       IDLE | ROLL | MOVE | GAME_OVER
 *   { type: 'WIN', player }
 *   { type: 'RESET' }
 *   { type: 'HEARTBEAT' }
 * Token progress values: see game/gameConstants.js.
 */
import { PLAYERS, STATUS, YARD, FINISH } from '../game/gameConstants.js';
import { MockHardwareService } from './mockHardwareService.js';

const isPlayer = (p) => PLAYERS.includes(p);
const isToken = (t) => Number.isInteger(t) && t >= 0 && t <= 3;
const isProgress = (p) => Number.isInteger(p) && p >= YARD && p <= FINISH;
const isDice = (v) => Number.isInteger(v) && v >= 1 && v <= 6;
const isMoves = (m) => Array.isArray(m) && m.every((x) => isToken(x?.token) && isProgress(x?.to));

/** Trust boundary: anything coming off the wire is checked before it reaches the UI state. */
export function isValidMessage(m) {
  if (!m || typeof m !== 'object') return false;
  switch (m.type) {
    case 'DICE': return isPlayer(m.player) && isDice(m.value);
    case 'TURN': return isPlayer(m.player);
    case 'VALID_MOVES': return isPlayer(m.player) && isMoves(m.moves);
    case 'MOVE': return isPlayer(m.player) && isToken(m.token) && isProgress(m.from) && isProgress(m.to);
    case 'CAPTURE': return isPlayer(m.player) && isToken(m.token) && isPlayer(m.by);
    case 'STATUS': return m.status in STATUS;
    case 'WIN': return isPlayer(m.player);
    case 'RESET':
    case 'HEARTBEAT': return true;
    case 'STATE':
      return (
        m.status in STATUS &&
        (m.currentPlayer == null || isPlayer(m.currentPlayer)) &&
        (m.dice == null || isDice(m.dice)) &&
        (m.winner == null || isPlayer(m.winner)) &&
        (m.moves == null || isMoves(m.moves)) &&
        PLAYERS.every((p) => Array.isArray(m.tokens?.[p]) && m.tokens[p].length === 4 && m.tokens[p].every(isProgress))
      );
    default: return false;
  }
}

export class WebSocketHardwareService {
  constructor(url) {
    this.url = url;
    this.listeners = new Set();
    this.ws = null;
    this.wanted = false;
    this.retry = null;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(msg) {
    this.listeners.forEach((fn) => fn(msg));
  }

  connect() {
    this.wanted = true;
    clearTimeout(this.retry);
    this.emit({ type: 'LINK', status: 'connecting' });
    let ws;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.emit({ type: 'LINK', status: 'closed' });
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.emit({ type: 'LINK', status: 'open', board: 'FPGA via serial bridge' });
      this.send({ type: 'GET_STATE' });
    };
    ws.onmessage = (e) => {
      try {
        this.emit(JSON.parse(e.data));
      } catch {
        this.emit({ type: 'MALFORMED' }); // counted as rejected by the hook
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.emit({ type: 'LINK', status: 'closed' });
      if (this.wanted) this.retry = setTimeout(() => this.connect(), 2000);
    };
  }

  disconnect() {
    this.wanted = false;
    clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.emit({ type: 'LINK', status: 'closed' });
  }

  send(cmd) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(cmd));
  }
}

export function createHardwareService({ source, url }) {
  return source === 'websocket' ? new WebSocketHardwareService(url) : new MockHardwareService();
}
