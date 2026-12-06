import { Star, ArrowRight } from 'lucide-react';
import { PLAYERS, PLAYER_INFO, START_INDEX, SAFE_TRACK } from '../game/gameConstants.js';

const START_ROTATION = { red: 0, green: 90, blue: 180, yellow: 270 }; // direction of travel off the start cell

/** One square of the cross-shaped track, drawn inside the board SVG (1 unit = 1 cell). */
export default function LudoCell({ r, c, kind, idx, color }) {
  const startOf = kind === 'track' ? PLAYERS.find((p) => START_INDEX[p] === idx) : null;
  const fillColor = kind === 'home' ? color : startOf;
  const isStar = kind === 'track' && SAFE_TRACK.includes(idx) && !startOf;

  return (
    <g>
      <rect
        x={c}
        y={r}
        width={1}
        height={1}
        className="cell"
        fill={fillColor ? PLAYER_INFO[fillColor].color : 'var(--cell)'}
      />
      {startOf && (
        <g transform={`rotate(${START_ROTATION[startOf]} ${c + 0.5} ${r + 0.5})`}>
          <ArrowRight x={c + 0.2} y={r + 0.2} width={0.6} height={0.6} color="#fff" strokeWidth={3} />
        </g>
      )}
      {isStar && <Star x={c + 0.18} y={r + 0.18} width={0.64} height={0.64} className="safe-star" strokeWidth={2} />}
    </g>
  );
}
