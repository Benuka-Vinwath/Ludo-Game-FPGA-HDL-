/*
 * Hardware communication layer.
 *
 * A browser cannot read FPGA pins. Two real paths:
 *   FPGA --UART--> USB-serial --> this app (Web Serial, Chrome/Edge; frames decoded in fpgaProtocol.js)
 *   FPGA --UART--> USB-serial --> bridge process on the PC --WebSocket--> this app (one JSON message each)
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
 *   { type: 'SELECT', player, token }                token previewed on the board (first button press)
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
import { parseFrames, snapshotMessages, stateMessage, RESET_BYTE } from './fpgaProtocol.js';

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
    case 'SELECT': return isPlayer(m.player) && isToken(m.token);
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
        (m.selected == null || isToken(m.selected)) &&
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

/** Talks to the board directly over its USB-UART. The browser asks once which serial port to use. */
export class WebSerialHardwareService {
  constructor() {
    this.listeners = new Set();
    this.port = null;
    this.reader = null;
    this.last = null;
    this.beat = 0;
    this.wanted = false;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(msg) {
    this.listeners.forEach((fn) => fn(msg));
  }

  async connect() {
    this.wanted = true;
    this.emit({ type: 'LINK', status: 'connecting' });
    try {
      const [granted] = await navigator.serial.getPorts();
      if (!this.wanted) return;
      const port = granted ?? (await navigator.serial.requestPort()); // needs a click: Settings > Apply
      await port.open({ baudRate: 115200 });
      if (!this.wanted) return port.close();
      this.port = port;
    } catch {
      this.emit({ type: 'LINK', status: 'closed' }); // no Web Serial, no port picked, or port busy
      return;
    }
    this.emit({ type: 'LINK', status: 'open', board: 'Nexys A7 over USB serial' });
    this.read();
  }

  async read() {
    let buf = new Uint8Array(0);
    this.last = null;
    try {
      this.reader = this.port.readable.getReader();
      for (;;) {
        const { value, done } = await this.reader.read();
        if (done) break;
        const joined = new Uint8Array(buf.length + value.length);
        joined.set(buf);
        joined.set(value, buf.length);
        const { snapshots, rest } = parseFrames(joined);
        buf = rest;
        snapshots.forEach((s) => this.onSnapshot(s));
      }
    } catch {
      // unplugged or cancelled by disconnect()
    }
    if (this.wanted) this.disconnect();
  }

  onSnapshot(s) {
    const msgs = snapshotMessages(this.last, s);
    this.last = s;
    msgs.forEach((m) => this.emit(m));
    if (!msgs.length && Date.now() - this.beat > 1000) {
      this.beat = Date.now(); // ~460 identical frames a second become one heartbeat
      this.emit({ type: 'HEARTBEAT' });
    }
  }

  async disconnect() {
    this.wanted = false;
    const { port, reader } = this;
    this.port = null;
    this.reader = null;
    this.emit({ type: 'LINK', status: 'closed' });
    try {
      await reader?.cancel();
      reader?.releaseLock();
      await port?.close();
    } catch {
      // already gone
    }
  }

  async send(cmd) {
    if (cmd?.type === 'GET_STATE' && this.last) this.emit(stateMessage(this.last));
    if (cmd?.type !== 'RESET' || !this.port?.writable) return;
    const writer = this.port.writable.getWriter();
    try {
      await writer.write(Uint8Array.of(RESET_BYTE));
    } finally {
      writer.releaseLock();
    }
  }
}

export function createHardwareService({ source, url }) {
  if (source === 'serial') return new WebSerialHardwareService();
  return source === 'websocket' ? new WebSocketHardwareService(url) : new MockHardwareService();
}
