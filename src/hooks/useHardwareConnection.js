import { useEffect, useRef, useState } from 'react';
import { createHardwareService, isValidMessage } from '../services/hardwareService.js';
import { CONNECTION, DATA_TIMEOUT_MS } from '../game/gameConstants.js';

const idle = { link: 'closed', board: null, lastUpdate: null, messages: 0, rejected: 0 };

/** Owns the hardware service, tracks link health and forwards validated FPGA messages. */
export function useHardwareConnection({ source, url }, onMessage) {
  const [conn, setConn] = useState(idle);
  const [service, setService] = useState(null);
  const [now, setNow] = useState(Date.now());
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    const svc = createHardwareService({ source, url });
    setService(svc);
    setConn(idle);
    const unsubscribe = svc.subscribe((msg) => {
      if (msg?.type === 'LINK') {
        setConn((c) => ({ ...c, link: msg.status, board: msg.board ?? c.board }));
        return;
      }
      if (!isValidMessage(msg)) {
        setConn((c) => ({ ...c, rejected: c.rejected + 1 }));
        return;
      }
      const at = Date.now();
      setConn((c) => ({ ...c, lastUpdate: at, messages: c.messages + 1 }));
      onMessageRef.current({ ...msg, at });
    });
    svc.connect();
    return () => {
      unsubscribe();
      svc.disconnect();
    };
  }, [source, url]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  let status = CONNECTION.DISCONNECTED;
  if (conn.link === 'connecting') status = CONNECTION.WAITING;
  if (conn.link === 'open') {
    const fresh = conn.lastUpdate && now - conn.lastUpdate < DATA_TIMEOUT_MS;
    status = fresh ? CONNECTION.CONNECTED : CONNECTION.WAITING;
  }

  return {
    ...conn,
    status,
    now,
    source,
    url,
    service,
    connect: () => service?.connect(),
    disconnect: () => service?.disconnect(),
    send: (cmd) => service?.send(cmd),
  };
}
