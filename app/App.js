import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';

import { C } from './src/theme';
import { SettingsProvider } from './src/store/settings';
import Picker from './src/screens/Picker';
import GameLibrary from './src/screens/GameLibrary';
import Pad from './src/screens/KartPad';
import Settings from './src/screens/Settings';

// ── App root ────────────────────────────────────────────
export default function App() {
  useKeepAwake();
  const [player, setPlayer] = useState(null);
  const [choosingPlayer, setChoosingPlayer] = useState(false);
  const [layout, setLayout] = useState('full'); // 'full' | 'left' | 'right'
  const [compact, setCompact] = useState(false); // oculta dpad, stick derecho, capture, home
  // null = cerrado; 1..4 = abierto con ese perfil preseleccionado
  const [settingsSlot, setSettingsSlot] = useState(null);

  useEffect(() => {
    ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.LANDSCAPE
    ).catch(() => {});
  }, []);

  return (
    <SettingsProvider>
      <View style={s.root}>
        <StatusBar hidden />
        {player == null && !choosingPlayer ? (
          <GameLibrary onSelectGame={(game) => { setSettingsSlot(null); setChoosingPlayer(true); }}
            onOpenSettings={() => setSettingsSlot(1)} />
        ) : player == null ? (
          <Picker
            layout={layout}
            onLayout={setLayout}
            onPick={(slot) => {
              setPlayer(slot);
            }}
            onBackToGames={() => setChoosingPlayer(false)}
            onOpenSettings={(slot) => setSettingsSlot(slot ?? 1)}
          />
        ) : (
          <Pad
            paused={settingsSlot != null}
            player={player}
            layout={layout}
            compact={compact}
            onToggleCompact={() => setCompact((c) => !c)}
            onBack={() => setPlayer(null)}
            onOpenSettings={() => setSettingsSlot(player ?? 1)}
          />
        )}
        {/* Overlay: el Pad sigue montado debajo → el WS no se corta y el
            config (engage/release/nombre/tema) se reenvía en vivo.
            activePlayer: slot del Pad montado (null si vino del Picker) —
            la háptica global solo sigue al perfil realmente activo. */}
        {settingsSlot != null && (
          <Settings
            initialSlot={settingsSlot}
            activePlayer={player}
            onClose={() => setSettingsSlot(null)}
          />
        )}
      </View>
    </SettingsProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
});
