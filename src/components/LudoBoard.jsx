import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import LudoCell from './LudoCell.jsx';
import Token from './Token.jsx';
import { PLAYERS, PLAYER_INFO, YARD, FINISH } from '../game/gameConstants.js';
import { boardCells, cellOf, tokenPoint, yardSpot, YARD_ORIGIN } from '../game/boardLayout.js';

const pct = (v) => `${(v / 15) * 100}%`;

const TRIANGLES = {
  red: '6,6 7.5,7.5 6,9',
  green: '6,6 9,6 7.5,7.5',
  blue: '9,6 9,9 7.5,7.5',
  yellow: '6,9 9,9 7.5,7.5',
};

// Spread tokens that share a cell so every one stays visible.
const STACK = {
  1: [{ x: 0, y: 0, scale: 1 }],
  2: [{ x: -24, y: 0, scale: 0.78 }, { x: 24, y: 0, scale: 0.78 }],
  3: [{ x: -26, y: -22, scale: 0.68 }, { x: 26, y: -22, scale: 0.68 }, { x: 0, y: 24, scale: 0.68 }],
  4: [{ x: -26, y: -26, scale: 0.64 }, { x: 26, y: -26, scale: 0.64 }, { x: -26, y: 26, scale: 0.64 }, { x: 26, y: 26, scale: 0.64 }],
};

function tokenOffsets(tokens) {
  const groups = new Map();
  const offsets = {};
  for (const p of PLAYERS) {
    tokens[p].forEach((progress, i) => {
      const key = `${p}${i}`;
      if (progress === YARD) offsets[key] = { x: 0, y: 0, scale: 1.12 };
      else if (progress === FINISH) offsets[key] = { x: 0, y: 0, scale: 0.5 };
      else {
        const cell = cellOf(p, progress).join(',');
        groups.set(cell, [...(groups.get(cell) ?? []), key]);
      }
    });
  }
  for (const keys of groups.values()) {
    const layout = STACK[Math.min(keys.length, 4)];
    keys.forEach((k, i) => (offsets[k] = layout[i % layout.length]));
  }
  return offsets;
}

export default function LudoBoard({ state }) {
  const { tokens, currentPlayer, moves, selected, banner, status } = state;
  const previews = selected == null ? moves : moves.filter((m) => m.token === selected);
  const cells = useMemo(boardCells, []);
  const offsets = tokenOffsets(tokens);
  const movable = new Set(moves.map((m) => m.token));

  const [shownBanner, setShownBanner] = useState(null);
  useEffect(() => {
    if (!banner) return;
    setShownBanner(banner);
    const t = setTimeout(() => setShownBanner(null), 2200);
    return () => clearTimeout(t);
  }, [banner]);

  return (
    <div className="board" data-status={status}>
      <svg viewBox="0 0 15 15" className="board-svg" aria-label="Ludo board">
        <rect width="15" height="15" fill="var(--cell)" />
        {PLAYERS.map((p) => {
          const [r0, c0] = YARD_ORIGIN[p];
          const { color, dark } = PLAYER_INFO[p];
          return (
            <g key={p}>
              <rect x={c0} y={r0} width="6" height="6" fill={color} />
              <rect x={c0 + 0.85} y={r0 + 0.85} width="4.3" height="4.3" rx="0.45" className="yard-inner" />
              {[0, 1, 2, 3].map((i) => {
                const s = yardSpot(p, i);
                return <circle key={i} cx={s.x} cy={s.y} r="0.62" fill={color} fillOpacity="0.22" stroke={dark} strokeWidth="0.06" />;
              })}
            </g>
          );
        })}
        {cells.map((cell) => (
          <LudoCell key={`${cell.r},${cell.c}`} {...cell} />
        ))}
        {PLAYERS.map((p) => (
          <polygon key={p} points={TRIANGLES[p]} fill={PLAYER_INFO[p].color} className="center-tri" />
        ))}
        <rect x="6" y="6" width="3" height="3" className="center-frame" />
        <rect x="0" y="0" width="15" height="15" className="board-frame" />
      </svg>

      <div className="board-overlay">
        {PLAYERS.map((p) => {
          const [r0, c0] = YARD_ORIGIN[p];
          return (
            <div
              key={p}
              className={`yard-glow${p === currentPlayer ? ' on' : ''}`}
              style={{ left: pct(c0), top: pct(r0), '--c': PLAYER_INFO[p].color }}
            />
          );
        })}

        {currentPlayer &&
          previews.map((m) => {
            const pt = tokenPoint(currentPlayer, m.token, m.to);
            return (
              <motion.div
                key={`${m.token}-${m.to}`}
                className="dest-marker"
                style={{ left: pct(pt.x), top: pct(pt.y), '--c': PLAYER_INFO[currentPlayer].color }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                {m.token + 1}
              </motion.div>
            );
          })}

        {PLAYERS.map((p) =>
          tokens[p].map((progress, i) => (
            <Token
              key={`${p}${i}`}
              color={p}
              index={i}
              progress={progress}
              offset={offsets[`${p}${i}`]}
              active={p === currentPlayer}
              movable={p === currentPlayer && movable.has(i)}
            />
          ))
        )}

        <AnimatePresence>
          {shownBanner && (
            <motion.div
              key={shownBanner.id}
              className="board-banner"
              style={{ '--c': PLAYER_INFO[shownBanner.color].color }}
              initial={{ opacity: 0, y: -16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
            >
              {shownBanner.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
