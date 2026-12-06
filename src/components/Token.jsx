import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { movePath } from '../game/boardLayout.js';
import { PLAYER_INFO, STEP_SECONDS } from '../game/gameConstants.js';

const pct = (v) => `${(v / 15) * 100}%`;

/**
 * A token at the FPGA-reported progress. When progress changes, it walks the board path
 * from the previous value to the new one (straight back to the yard on capture/reset).
 */
export default function Token({ color, index, progress, offset, movable, active }) {
  // Derived-state pattern: remember where we came from without effects (StrictMode-safe).
  const [anim, setAnim] = useState({ from: progress, to: progress });
  if (anim.to !== progress) setAnim({ from: anim.to, to: progress });

  const path = useMemo(() => movePath(color, index, anim.from, anim.to), [color, index, anim]);
  const backwards = anim.to < anim.from || anim.to - anim.from > 12; // direct glide, see movePath
  const segs = path.length - 1;
  const last = path[path.length - 1];
  const info = PLAYER_INFO[color];

  return (
    <motion.div
      className="token-slot"
      style={{ zIndex: Math.round(last.y * 10) + (active ? 300 : 0) + (movable ? 300 : 0) }}
      initial={false}
      animate={{
        left: path.map((p) => pct(p.x)),
        top: path.map((p) => pct(p.y)),
        scale: segs ? path.map((_, i) => (i === 0 || i === segs ? 1 : 1.18)) : 1,
      }}
      transition={{
        duration: backwards ? 0.6 : segs * STEP_SECONDS,
        ease: backwards || segs < 2 ? 'easeInOut' : Array(segs).fill('easeInOut'),
      }}
    >
      <motion.div
        className={`token${movable ? ' movable' : ''}`}
        style={{ '--c': info.color, '--d': info.dark, '--l': info.light }}
        initial={false}
        animate={{ x: `${offset.x}%`, y: `${offset.y}%`, scale: offset.scale }}
        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        title={`${info.name} token ${index + 1}`}
      >
        <span className="token-cap" />
      </motion.div>
    </motion.div>
  );
}
