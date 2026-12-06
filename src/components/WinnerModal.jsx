import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Trophy, RotateCcw, X } from 'lucide-react';
import { PLAYERS, PLAYER_INFO } from '../game/gameConstants.js';

// Deterministic scatter for confetti (cosmetic) — no game value ever comes from here.
const hash = (i, k) => {
  const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const CONFETTI = Array.from({ length: 60 }, (_, i) => ({
  left: hash(i, 1) * 100,
  delay: hash(i, 2) * 1.2,
  duration: 2.4 + hash(i, 3) * 1.8,
  drift: (hash(i, 4) - 0.5) * 160,
  spin: 360 + hash(i, 5) * 540,
  color: PLAYER_INFO[PLAYERS[i % 4]].color,
  round: i % 3 === 0,
}));

export default function WinnerModal({ winner, onRestart }) {
  const [dismissed, setDismissed] = useState(null);
  useEffect(() => setDismissed(null), [winner]);
  const open = winner && dismissed !== winner;
  const info = winner ? PLAYER_INFO[winner] : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="confetti" aria-hidden>
            {CONFETTI.map((c, i) => (
              <motion.span
                key={i}
                style={{ left: `${c.left}%`, background: c.color, borderRadius: c.round ? '50%' : 2 }}
                initial={{ y: '-10vh', x: 0, rotate: 0, opacity: 1 }}
                animate={{ y: '110vh', x: c.drift, rotate: c.spin }}
                transition={{ duration: c.duration, delay: c.delay, repeat: Infinity, ease: 'linear' }}
              />
            ))}
          </div>

          <motion.div
            className="winner-card"
            style={{ '--c': info.color, '--d': info.dark, '--l': info.light }}
            initial={{ scale: 0.7, y: 40, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
            role="dialog"
            aria-label={`${info.name} wins`}
          >
            <button className="btn ghost icon close" onClick={() => setDismissed(winner)} aria-label="Close">
              <X size={18} />
            </button>
            <motion.div
              className="trophy"
              animate={{ rotate: [0, -8, 8, -4, 0], scale: [1, 1.08, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 0.8 }}
            >
              <Trophy size={56} />
            </motion.div>
            <p className="winner-kicker">Victory confirmed by FPGA</p>
            <h2>{info.name} wins!</h2>
            <p className="winner-sub">{info.label} has brought every token home.</p>
            <div className="winner-actions">
              <button className="btn ghost" onClick={() => setDismissed(winner)}>
                View board
              </button>
              <button className="btn primary" onClick={onRestart}>
                <RotateCcw size={16} /> New game
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
