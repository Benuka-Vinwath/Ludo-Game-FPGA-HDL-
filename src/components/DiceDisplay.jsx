import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Cpu } from 'lucide-react';
import { PLAYER_INFO } from '../game/gameConstants.js';

const PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
const SPIN_FACES = [3, 6, 2, 5, 1, 4]; // cosmetic tumble only; the result is always the FPGA value
const ROLL_MS = 750;

function Face({ value }) {
  return (
    <div className="die-face">
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={value && PIPS[value].includes(i) ? 'pip on' : 'pip'} />
      ))}
    </div>
  );
}

export default function DiceDisplay({ dice, currentPlayer }) {
  const [face, setFace] = useState(dice?.value ?? null);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    if (!dice) {
      setFace(null);
      return;
    }
    setRolling(true);
    let i = 0;
    const tumble = setInterval(() => setFace(SPIN_FACES[i++ % SPIN_FACES.length]), 80);
    const land = setTimeout(() => {
      clearInterval(tumble);
      setFace(dice.value);
      setRolling(false);
    }, ROLL_MS);
    return () => {
      clearInterval(tumble);
      clearTimeout(land);
    };
  }, [dice?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const owner = dice?.player ?? currentPlayer;
  const info = owner ? PLAYER_INFO[owner] : null;

  return (
    <section className="card dice-card" style={{ '--c': info?.color ?? '#64748b' }}>
      <div className="card-head">
        <span className="card-title">Dice</span>
        <span className="chip mono">
          <Cpu size={12} /> FPGA LFSR
        </span>
      </div>

      <div className="dice-stage">
        <motion.div
          key={dice?.seq ?? 'none'}
          className={`die${rolling ? ' rolling' : ''}${!rolling && dice ? ' landed' : ''}`}
          initial={dice ? { rotate: -200, scale: 0.6, y: -30 } : false}
          animate={{ rotate: 0, scale: 1, y: 0 }}
          transition={{ duration: ROLL_MS / 1000, ease: [0.2, 0.8, 0.3, 1.1] }}
        >
          <Face value={face} />
        </motion.div>
      </div>

      <div className="dice-result">
        {dice ? (
          <>
            <span className="dice-who">{rolling ? `${info.name} is rolling…` : `${info.name} rolled`}</span>
            <motion.span
              key={`${dice.seq}-${rolling}`}
              className="dice-value"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: rolling ? 0.25 : 1 }}
            >
              {rolling ? '–' : dice.value}
            </motion.span>
          </>
        ) : (
          <span className="dice-who">Waiting for the first roll from the FPGA</span>
        )}
      </div>
    </section>
  );
}
