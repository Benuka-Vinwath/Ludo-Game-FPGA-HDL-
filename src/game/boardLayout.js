// Geometry of the 15x15 board. Cells are [row, col]; points are {x, y} in cell units (centre = index + 0.5).
// Corners: red top-left, green top-right, blue bottom-right, yellow bottom-left.
import { START_INDEX, TRACK_LENGTH, YARD, FINISH, LAST_TRACK } from './gameConstants.js';

const seg = (r, c, dr, dc, n) => Array.from({ length: n }, (_, i) => [r + dr * i, c + dc * i]);

// 52 shared cells, clockwise, index 0 = red start.
export const TRACK = [
  ...seg(6, 1, 0, 1, 5),
  ...seg(5, 6, -1, 0, 6),
  [0, 7],
  ...seg(0, 8, 1, 0, 6),
  ...seg(6, 9, 0, 1, 6),
  [7, 14],
  ...seg(8, 14, 0, -1, 6),
  ...seg(9, 8, 1, 0, 6),
  [14, 7],
  ...seg(14, 6, -1, 0, 6),
  ...seg(8, 5, 0, -1, 6),
  [7, 0],
  [6, 0],
];

export const HOME_PATHS = {
  red: seg(7, 1, 0, 1, 5),
  green: seg(1, 7, 1, 0, 5),
  blue: seg(7, 13, 0, -1, 5),
  yellow: seg(13, 7, -1, 0, 5),
};

export const YARD_ORIGIN = { red: [0, 0], green: [0, 9], blue: [9, 9], yellow: [9, 0] };

const FINISH_CENTER = {
  red: { x: 6.55, y: 7.5 },
  green: { x: 7.5, y: 6.55 },
  blue: { x: 8.45, y: 7.5 },
  yellow: { x: 7.5, y: 8.45 },
};

const centre = ([r, c]) => ({ x: c + 0.5, y: r + 0.5 });

export function yardSpot(color, i) {
  const [r0, c0] = YARD_ORIGIN[color];
  return { x: c0 + (i % 2 ? 4 : 2), y: r0 + (i < 2 ? 2 : 4) };
}

/** Board cell occupied by a token, or null when it is in the yard or finished. */
export function cellOf(color, progress) {
  if (progress >= 0 && progress <= LAST_TRACK) return TRACK[(START_INDEX[color] + progress) % TRACK_LENGTH];
  if (progress > LAST_TRACK && progress < FINISH) return HOME_PATHS[color][progress - LAST_TRACK - 1];
  return null;
}

export function tokenPoint(color, i, progress) {
  if (progress === YARD) return yardSpot(color, i);
  if (progress === FINISH) {
    const f = FINISH_CENTER[color];
    return { x: f.x + (i % 2 ? 0.22 : -0.22), y: f.y + (i < 2 ? -0.22 : 0.22) };
  }
  return centre(cellOf(color, progress));
}

/** Points a token passes through when the FPGA reports a move from -> to. */
export function movePath(color, i, from, to) {
  if (from === to) return [tokenPoint(color, i, to)];
  // Backwards = captured/reset; >12 cells can only be a STATE resync, so glide instead of walking.
  if (to < from || to - from > 12) return [tokenPoint(color, i, from), tokenPoint(color, i, to)];
  const pts = [tokenPoint(color, i, from)];
  for (let p = Math.max(from + 1, 0); p <= to; p++) pts.push(tokenPoint(color, i, p));
  return pts;
}

/** Every non-yard, non-centre cell with its role, for drawing the board. */
export function boardCells() {
  const cells = [];
  const roleAt = new Map();
  TRACK.forEach(([r, c], idx) => roleAt.set(`${r},${c}`, { kind: 'track', idx }));
  Object.entries(HOME_PATHS).forEach(([color, path]) =>
    path.forEach(([r, c]) => roleAt.set(`${r},${c}`, { kind: 'home', color }))
  );
  for (const [key, role] of roleAt) {
    const [r, c] = key.split(',').map(Number);
    cells.push({ r, c, ...role });
  }
  return cells;
}
