import { Cpu } from 'lucide-react';
import { CONNECTION, STATUS_LABEL } from '../game/gameConstants.js';

export const LINK_TONE = {
  [CONNECTION.CONNECTED]: 'ok',
  [CONNECTION.DISCONNECTED]: 'bad',
  [CONNECTION.WAITING]: 'warn',
};

export function ConnectionPill({ status }) {
  return (
    <span className={`conn-pill ${LINK_TONE[status]}`}>
      <span className="dot" />
      {status}
    </span>
  );
}

function ago(now, t) {
  if (!t) return 'never';
  const s = Math.max(0, Math.round((now - t) / 1000));
  return s < 1 ? 'just now' : `${s}s ago`;
}

export default function HardwareStatus({ hw, gameStatus }) {
  const link = { open: 'Link open', connecting: 'Opening link…', closed: 'Link closed' }[hw.link];
  return (
    <section className="card hw-card">
      <div className="card-head">
        <span className="card-title">
          <Cpu size={14} /> Hardware
        </span>
        <ConnectionPill status={hw.status} />
      </div>
      <dl className="hw-rows">
        <dt>FPGA board</dt>
        <dd>{hw.board ?? '—'}</dd>
        <dt>Interface</dt>
        <dd className="mono">{{ websocket: hw.url, serial: 'USB serial 115200' }[hw.source] ?? 'Mock (in-browser)'}</dd>
        <dt>Communication</dt>
        <dd>{link}</dd>
        <dt>Last update</dt>
        <dd>{ago(hw.now, hw.lastUpdate)}</dd>
        <dt>Frames rx / rejected</dt>
        <dd className="mono">
          {hw.messages} / <span className={hw.rejected ? 'warn-text' : ''}>{hw.rejected}</span>
        </dd>
        <dt>Game state</dt>
        <dd>{STATUS_LABEL[gameStatus]}</dd>
      </dl>
    </section>
  );
}
