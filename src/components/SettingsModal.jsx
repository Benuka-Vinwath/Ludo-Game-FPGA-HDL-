import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export default function SettingsModal({ open, settings, onSave, onClose }) {
  const [draft, setDraft] = useState(settings);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  return (
    <AnimatePresence onExitComplete={() => setDraft(settings)}>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.form
            className="settings-card"
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 10, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              onSave(draft);
            }}
            role="dialog"
            aria-label="Settings"
          >
            <div className="card-head">
              <span className="card-title">Settings</span>
              <button type="button" className="btn ghost icon" onClick={onClose} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <fieldset>
              <legend>FPGA data source</legend>
              <label className="radio">
                <input type="radio" checked={draft.source === 'mock'} onChange={() => set('source', 'mock')} />
                <span>
                  <strong>Mock FPGA</strong>
                  <small>Simulated board inside the browser, for frontend testing.</small>
                </span>
              </label>
              <label className="radio">
                <input type="radio" checked={draft.source === 'serial'} onChange={() => set('source', 'serial')} />
                <span>
                  <strong>USB serial (Nexys A7)</strong>
                  <small>Real FPGA straight over its USB cable. Chrome or Edge; pick the board's COM port.</small>
                </span>
              </label>
              <label className="radio">
                <input type="radio" checked={draft.source === 'websocket'} onChange={() => set('source', 'websocket')} />
                <span>
                  <strong>Serial bridge (WebSocket)</strong>
                  <small>Real FPGA: UART → USB → bridge process → this app.</small>
                </span>
              </label>
              <label className="field">
                Bridge URL
                <input
                  type="text"
                  value={draft.url}
                  disabled={draft.source !== 'websocket'}
                  onChange={(e) => set('url', e.target.value)}
                  pattern="wss?://.+"
                  required
                />
              </label>
            </fieldset>

            <label className="check">
              <input type="checkbox" checked={draft.devPanel} onChange={(e) => set('devPanel', e.target.checked)} />
              Show developer controls (mock mode only)
            </label>

            <div className="winner-actions">
              <button type="button" className="btn ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn primary">
                Apply
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
