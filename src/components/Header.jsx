import { Cpu, RotateCcw, Settings } from 'lucide-react';
import { ConnectionPill } from './HardwareStatus.jsx';
import { PLAYER_INFO, STATUS_LABEL } from '../game/gameConstants.js';

export default function Header({ connection, state, onSettings, onRestart }) {
  const turn = state.currentPlayer && PLAYER_INFO[state.currentPlayer];
  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark">
          <Cpu size={20} />
        </span>
        <div>
          <h1>
            FPGA <span>LUDO</span> ARENA
          </h1>
          <small>Hardware-driven four-player Ludo</small>
        </div>
      </div>

      <div className="header-mid">
        <ConnectionPill status={connection} />
        <span className="chip status-chip">
          {state.winner ? `${PLAYER_INFO[state.winner].name} won` : STATUS_LABEL[state.status]}
          {turn && !state.winner && (
            <b style={{ color: turn.color }}> · {turn.name}'s turn</b>
          )}
        </span>
      </div>

      <div className="header-actions">
        <button className="btn ghost icon" onClick={onSettings} aria-label="Settings" title="Settings">
          <Settings size={18} />
        </button>
        <button className="btn primary" onClick={onRestart} title="Send RESET to the FPGA">
          <RotateCcw size={16} /> Restart game
        </button>
      </div>
    </header>
  );
}
