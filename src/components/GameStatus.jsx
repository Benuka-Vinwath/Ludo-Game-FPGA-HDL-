import { AnimatePresence, motion } from 'framer-motion';
import { Activity } from 'lucide-react';
import { PLAYER_INFO, STATUS_LABEL } from '../game/gameConstants.js';

const time = (t) => (t ? new Date(t).toLocaleTimeString([], { hour12: false }) : '');

export default function GameStatus({ state }) {
  const info = state.currentPlayer ? PLAYER_INFO[state.currentPlayer] : null;
  return (
    <section className="card status-card">
      <div className="card-head">
        <span className="card-title">
          <Activity size={14} /> Game feed
        </span>
        <span className="chip">{STATUS_LABEL[state.status]}</span>
      </div>

      <div className="turn-line" style={{ '--c': info?.color ?? '#64748b' }}>
        <span className="turn-dot" />
        {info ? (
          <span>
            <strong>{info.name}</strong>'s turn
          </span>
        ) : (
          <span>No active turn</span>
        )}
      </div>

      <ul className="feed">
        <AnimatePresence initial={false}>
          {state.log.slice(0, 12).map((e) => (
            <motion.li
              key={e.id}
              layout
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              style={{ '--c': e.color ? PLAYER_INFO[e.color].color : '#64748b' }}
            >
              <span className="feed-time mono">{time(e.at)}</span>
              <span className="feed-text">{e.text}</span>
            </motion.li>
          ))}
        </AnimatePresence>
        {!state.log.length && <li className="feed-empty">Events from the FPGA will appear here.</li>}
      </ul>
    </section>
  );
}
