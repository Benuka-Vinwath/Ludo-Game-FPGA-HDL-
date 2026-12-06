import { motion } from 'framer-motion';
import { Crown, Home, Route, Flag, Swords, ShieldAlert } from 'lucide-react';
import { PLAYER_INFO, YARD, FINISH, LAST_TRACK } from '../game/gameConstants.js';

const stateOf = (p) => (p === YARD ? 'yard' : p === FINISH ? 'done' : p > LAST_TRACK ? 'home' : 'track');
const STATE_LABEL = { yard: 'In yard', track: 'On track', home: 'Home path', done: 'Finished' };

export default function PlayerPanel({ color, tokens, isCurrent, captures, winner, moves }) {
  const info = PLAYER_INFO[color];
  const states = tokens.map(stateOf);
  const count = (s) => states.filter((x) => x === s).length;
  const progress = tokens.reduce((sum, p) => sum + Math.max(p, 0), 0) / (FINISH * 4);
  const isWinner = winner === color;
  const movable = new Set(isCurrent ? moves.map((m) => m.token) : []);

  return (
    <motion.section
      className={`card player-panel${isCurrent ? ' current' : ''}${isWinner ? ' winner' : ''}`}
      style={{ '--c': info.color, '--d': info.dark, '--l': info.light }}
      animate={{ scale: isCurrent ? 1.015 : 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 22 }}
    >
      <div className="pp-head">
        <span className="pp-avatar">
          <span className="token mini" />
        </span>
        <div className="pp-name">
          <strong>{info.name}</strong>
          <small>{info.label}</small>
        </div>
        {isWinner ? (
          <span className="badge win">
            <Crown size={13} /> Winner
          </span>
        ) : (
          isCurrent && <span className="badge turn">Your turn</span>
        )}
      </div>

      <div className="pp-progress" title={`${Math.round(progress * 100)}% of the journey`}>
        <motion.span initial={false} animate={{ width: `${progress * 100}%` }} />
      </div>

      <div className="pp-stats">
        <span title="In yard"><Home size={13} /> {count('yard')}</span>
        <span title="On main track"><Route size={13} /> {count('track')}</span>
        <span title="On home path"><Flag size={13} /> {count('home')}</span>
        <span title="Finished"><Crown size={13} /> {count('done')}</span>
      </div>

      <div className="pp-tokens">
        {states.map((s, i) => (
          <span key={i} className={`pp-token ${s}${movable.has(i) ? ' movable' : ''}`} title={`Token ${i + 1}: ${STATE_LABEL[s]}`}>
            {i + 1}
          </span>
        ))}
      </div>

      <div className="pp-captures">
        <span title="Opponent tokens captured"><Swords size={12} /> {captures.made} captured</span>
        <span title="Own tokens lost"><ShieldAlert size={12} /> {captures.lost} lost</span>
      </div>
    </motion.section>
  );
}
