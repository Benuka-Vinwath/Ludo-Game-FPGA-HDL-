import { useReducer } from 'react';
import { PLAYERS, PLAYER_INFO, STATUS, FINISH, YARD, freshTokens } from '../game/gameConstants.js';

// Mirrors the FPGA state from its messages. No rules are evaluated here.
const freshCaptures = () => Object.fromEntries(PLAYERS.map((p) => [p, { made: 0, lost: 0 }]));

export const initialGameState = {
  status: STATUS.IDLE,
  currentPlayer: null,
  dice: null, // { value, player, seq }
  tokens: freshTokens(),
  moves: [], // valid moves for the current player, as reported by the FPGA
  selected: null, // token the current player is previewing (first button press)
  lastMove: null,
  captures: freshCaptures(),
  winner: null,
  log: [],
  banner: null,
  seq: 0,
};

const name = (p) => PLAYER_INFO[p].name;

function withLog(state, text, color, at) {
  const seq = state.seq + 1;
  return { ...state, seq, log: [{ id: seq, text, color, at }, ...state.log].slice(0, 40) };
}

function setToken(tokens, player, token, value) {
  return { ...tokens, [player]: tokens[player].map((p, i) => (i === token ? value : p)) };
}

export function gameReducer(state, m) {
  switch (m.type) {
    case 'STATE': {
      const s = {
        ...state,
        status: m.status,
        currentPlayer: m.currentPlayer ?? null,
        tokens: m.tokens,
        moves: m.moves ?? [],
        selected: m.selected ?? null,
        winner: m.winner ?? null,
        dice: m.dice ? { value: m.dice, player: m.currentPlayer, seq: state.seq + 1 } : null,
      };
      return withLog(s, 'Full state synchronised from FPGA', null, m.at);
    }
    case 'DICE': {
      const s = withLog(state, `${name(m.player)} rolled a ${m.value}`, m.player, m.at);
      return { ...s, dice: { value: m.value, player: m.player, seq: s.seq }, moves: [], selected: null };
    }
    case 'TURN':
      return withLog({ ...state, currentPlayer: m.player, moves: [], selected: null }, `${name(m.player)}'s turn`, m.player, m.at);
    case 'VALID_MOVES': {
      const s = { ...state, moves: m.moves };
      return m.moves.length ? s : withLog(s, `${name(m.player)} has no valid move`, m.player, m.at);
    }
    case 'SELECT':
      return { ...state, selected: m.token };
    case 'MOVE': {
      let s = { ...state, tokens: setToken(state.tokens, m.player, m.token, m.to), moves: [], selected: null, lastMove: m };
      const verb = m.from === YARD ? 'entered the board' : m.to === FINISH ? 'reached home' : `moved to ${m.to}`;
      s = withLog(s, `${name(m.player)} token ${m.token + 1} ${verb}`, m.player, m.at);
      if (m.to === FINISH) s.banner = { id: s.seq, color: m.player, text: `${name(m.player)} token home!` };
      return s;
    }
    case 'CAPTURE': {
      let s = { ...state, tokens: setToken(state.tokens, m.player, m.token, YARD) };
      s.captures = {
        ...s.captures,
        [m.by]: { ...s.captures[m.by], made: s.captures[m.by].made + 1 },
        [m.player]: { ...s.captures[m.player], lost: s.captures[m.player].lost + 1 },
      };
      s = withLog(s, `${name(m.by)} captured ${name(m.player)} token ${m.token + 1}`, m.by, m.at);
      s.banner = { id: s.seq, color: m.by, text: `${name(m.by)} captured ${name(m.player)}!` };
      return s;
    }
    case 'STATUS':
      return { ...state, status: m.status, moves: m.status === STATUS.MOVE ? state.moves : [] };
    case 'WIN':
      return withLog({ ...state, winner: m.player, status: STATUS.GAME_OVER, moves: [] }, `${name(m.player)} wins the game!`, m.player, m.at);
    case 'RESET':
      return withLog({ ...initialGameState, seq: state.seq, captures: freshCaptures() }, 'Game reset by FPGA', null, m.at);
    default:
      return state;
  }
}

export function useGameState() {
  const [state, dispatch] = useReducer(gameReducer, initialGameState);
  return { state, dispatch };
}
