// Shared vocabulary between the UI and the FPGA protocol.
// Token positions are sent by the FPGA as per-player progress counters:
//   -1        token is in its yard (base)
//   0 .. 50   on the shared 52-cell track, counted from the player's start cell
//   51 .. 55  on the player's coloured home path
//   56        finished (centre)

export const PLAYERS = ['red', 'green', 'blue', 'yellow']; // FPGA turn order (clockwise)

export const PLAYER_INFO = {
  red: { name: 'Red', label: 'Player 1', color: '#EF4444', dark: '#B91C1C', light: '#FCA5A5' },
  green: { name: 'Green', label: 'Player 2', color: '#22C55E', dark: '#15803D', light: '#86EFAC' },
  blue: { name: 'Blue', label: 'Player 3', color: '#3B82F6', dark: '#1D4ED8', light: '#93C5FD' },
  yellow: { name: 'Yellow', label: 'Player 4', color: '#FACC15', dark: '#CA8A04', light: '#FEF08A' },
};

export const TRACK_LENGTH = 52;
export const YARD = -1;
export const LAST_TRACK = 50;
export const FINISH = 56;

export const START_INDEX = { red: 0, green: 13, blue: 26, yellow: 39 };
export const SAFE_TRACK = []; // our rules have no safe cells (see fpga/src/ludo_fsm.v)

export const STATUS = {
  IDLE: 'IDLE',
  ROLL: 'ROLL',
  MOVE: 'MOVE',
  GAME_OVER: 'GAME_OVER',
};

export const STATUS_LABEL = {
  IDLE: 'Idle',
  ROLL: 'Waiting for dice',
  MOVE: 'Selecting token',
  GAME_OVER: 'Game over',
};

export const CONNECTION = {
  CONNECTED: 'CONNECTED',
  DISCONNECTED: 'DISCONNECTED',
  WAITING: 'WAITING FOR DATA',
};

export const DATA_TIMEOUT_MS = 4000; // no FPGA frame for this long => "waiting for data"
export const STEP_SECONDS = 0.16; // token animation time per cell

export const freshTokens = () => Object.fromEntries(PLAYERS.map((p) => [p, [YARD, YARD, YARD, YARD]]));
