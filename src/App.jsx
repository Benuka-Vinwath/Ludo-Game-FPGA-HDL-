import { useState } from 'react';
import Header from './components/Header.jsx';
import LudoBoard from './components/LudoBoard.jsx';
import DiceDisplay from './components/DiceDisplay.jsx';
import PlayerPanel from './components/PlayerPanel.jsx';
import HardwareStatus from './components/HardwareStatus.jsx';
import GameStatus from './components/GameStatus.jsx';
import WinnerModal from './components/WinnerModal.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import DevPanel from './components/DevPanel.jsx';
import { useGameState } from './hooks/useGameState.js';
import { useHardwareConnection } from './hooks/useHardwareConnection.js';

const SETTINGS_KEY = 'fpga-ludo-settings';
const DEFAULT_SETTINGS = { source: 'mock', url: 'ws://localhost:8765', devPanel: true };

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { state, dispatch } = useGameState();
  const hw = useHardwareConnection(settings, dispatch);
  const restart = () => hw.send({ type: 'RESET' });

  const panel = (color) => (
    <PlayerPanel
      color={color}
      tokens={state.tokens[color]}
      isCurrent={state.currentPlayer === color && !state.winner}
      captures={state.captures[color]}
      winner={state.winner}
      moves={state.moves}
    />
  );

  return (
    <div className="app">
      <Header connection={hw.status} state={state} onSettings={() => setSettingsOpen(true)} onRestart={restart} />

      <main className="arena">
        <aside className="side left">
          {panel('red')}
          <DiceDisplay dice={state.dice} currentPlayer={state.currentPlayer} />
          <HardwareStatus hw={hw} gameStatus={state.status} />
          {panel('yellow')}
        </aside>

        <section className="board-wrap">
          <LudoBoard state={state} />
        </section>

        <aside className="side right">
          {panel('green')}
          <GameStatus state={state} />
          {panel('blue')}
        </aside>
      </main>

      {settings.devPanel && hw.service?.dev && <DevPanel hw={hw} state={state} />}

      <WinnerModal winner={state.winner} onRestart={restart} />
      <SettingsModal
        key={settingsOpen}
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={(s) => {
          setSettings(s);
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
          setSettingsOpen(false);
        }}
      />
    </div>
  );
}
