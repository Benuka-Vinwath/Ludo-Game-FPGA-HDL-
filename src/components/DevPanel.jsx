import { useState } from 'react';
import { motion } from 'framer-motion';
import { Wrench, ChevronDown, Plug, Unplug, Dices, Play, Pause, Trophy, FlaskConical, RotateCcw, WifiOff } from 'lucide-react';
import { PLAYERS, PLAYER_INFO, STATUS, STATUS_LABEL } from '../game/gameConstants.js';

/**
 * Developer-only controls for the MOCK FPGA. They call the mock's simulation API directly and are
 * never part of the real hardware interface (the panel is hidden when a real bridge is selected).
 */
export default function DevPanel({ hw, state }) {
  const dev = hw.service.dev;
  const [open, setOpen] = useState(false);
  const [, rerender] = useState(0);
  const auto = dev.isAuto(); // read live: the mock stops auto-play itself when someone wins
  const streaming = dev.isStreaming();
  const linked = hw.link === 'open';
  const movable = new Set(state.moves.map((m) => m.token));
  const canRoll = linked && state.status === STATUS.ROLL;

  const toggle = (fn) => {
    fn();
    rerender((n) => n + 1);
  };

  return (
    <motion.aside className={`dev-panel${open ? ' open' : ''}`} layout>
      <button className="dev-toggle" onClick={() => setOpen(!open)}>
        <Wrench size={14} /> Mock FPGA · developer controls
        <ChevronDown size={14} className="chev" />
      </button>

      {open && (
        <div className="dev-body">
          <p className="dev-note">Frontend testing only — simulates hardware events. Not part of the FPGA interface.</p>

          <div className="dev-group">
            <label>Link</label>
            <div className="dev-row">
              {linked ? (
                <button className="btn sm" onClick={hw.disconnect}><Unplug size={13} /> Disconnect</button>
              ) : (
                <button className="btn sm" onClick={hw.connect}><Plug size={13} /> Connect</button>
              )}
              <button
                className={`btn sm${streaming ? '' : ' active'}`}
                onClick={() => toggle(() => dev.setStreaming(!streaming))}
                title="Stop heartbeat frames to show the WAITING FOR DATA state"
              >
                <WifiOff size={13} /> {streaming ? 'Stall data' : 'Resume data'}
              </button>
            </div>
          </div>

          <div className="dev-group">
            <label>Dice event</label>
            <div className="dev-row">
              <button className="btn sm" disabled={!canRoll} onClick={() => dev.roll()}><Dices size={13} /> LFSR roll</button>
              {[1, 2, 3, 4, 5, 6].map((v) => (
                <button key={v} className="btn sm square" disabled={!canRoll} onClick={() => dev.roll(v)}>{v}</button>
              ))}
            </div>
          </div>

          <div className="dev-group">
            <label>Move token {state.currentPlayer && `(${PLAYER_INFO[state.currentPlayer].name})`}</label>
            <div className="dev-row">
              {[0, 1, 2, 3].map((t) => (
                <button key={t} className="btn sm" disabled={!movable.has(t)} onClick={() => dev.move(t)}>Token {t + 1}</button>
              ))}
            </div>
          </div>

          <div className="dev-group">
            <label>Set current player</label>
            <div className="dev-row">
              {PLAYERS.map((p) => (
                <button key={p} className="btn sm swatch" disabled={!linked} style={{ '--c': PLAYER_INFO[p].color }} onClick={() => dev.setTurn(p)}>
                  {PLAYER_INFO[p].name}
                </button>
              ))}
            </div>
          </div>

          <div className="dev-group">
            <label>Game status</label>
            <div className="dev-row">
              <select value={state.status} disabled={!linked} onChange={(e) => dev.setStatus(e.target.value)}>
                {Object.keys(STATUS).map((s) => (
                  <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="dev-group">
            <label>Declare winner</label>
            <div className="dev-row">
              {PLAYERS.map((p) => (
                <button key={p} className="btn sm swatch" disabled={!linked} style={{ '--c': PLAYER_INFO[p].color }} onClick={() => dev.declareWinner(p)}>
                  <Trophy size={12} /> {PLAYER_INFO[p].name}
                </button>
              ))}
            </div>
          </div>

          <div className="dev-group">
            <label>Simulation</label>
            <div className="dev-row">
              <button className={`btn sm${auto ? ' active' : ''}`} disabled={!linked} onClick={() => toggle(() => dev.setAuto(!auto))}>
                {auto ? <Pause size={13} /> : <Play size={13} />} {auto ? 'Stop auto-play' : 'Auto-play'}
              </button>
              <button className="btn sm" disabled={!linked} onClick={dev.loadEndgame}><FlaskConical size={13} /> Endgame</button>
              <button className="btn sm" disabled={!linked} onClick={dev.reset}><RotateCcw size={13} /> Reset</button>
            </div>
          </div>
        </div>
      )}
    </motion.aside>
  );
}
