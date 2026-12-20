import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { resolveTheme } from '../theme';
import { setIntensity } from '../haptics';
import { useSettings } from '../store/settings';
import { useConnection } from '../net/connection';
import KartTouchSurface from '../components/KartTouchSurface';
import { createKartInput } from '../controls/kart-input';
import useKartSensors from '../controls/useKartSensors';
import { createSmashInput } from '../controls/game-controls';
import { GAME_PROFILES } from '../controls/games';
import ClassicController from '../components/ClassicController';

export default function KartPad({ player, paused, onBack, onOpenSettings }) {
  const { settings, update } = useSettings();
  const game = GAME_PROFILES[settings.game] ? settings.game : 'kart';
  const gameMode = GAME_PROFILES[game].mode;
  const isKart = gameMode === 'kart';
  const classic = settings.controllerMode === 'classic';
  const profile = settings.profiles[player];
  const theme = resolveTheme(profile.themeId);
  const accent = player === 1 ? theme.accentL : theme.accentR;
  const [gyroOn, setGyroOn] = useState(false);
  const [acceleratorLocked, setAcceleratorLocked] = useState(false);
  const [recalibration, recalibrate] = useState(0);
  const [foreground, setForeground] = useState(!['background', 'inactive'].includes(AppState.currentState));
  const [touchGeneration, resetTouches] = useState(0);
  // Steering is already sent as left-stick input. Do not enable a second
  // steering path inside the emulator through DSU.
  const { status, send, rtt, serverInfo, session } = useConnection(player, profile, { motion: false });
  const input = useMemo(() => isKart ? createKartInput(send, { onAcceleratorLock: setAcceleratorLocked }) : createSmashInput(send), [send, isKart]);
  const enabled = foreground && !paused && status === 'conectado';
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const sensors = useKartSensors({ input, enabled: enabled && isKart, gyroOn: gyroOn && isKart,
    shakeItem: isKart && profile.shakeItem, tiltDrift: isKart && profile.tiltDrift, session: `${session}:${recalibration}` });
  useEffect(() => { setIntensity(profile.hapticLevel); }, [profile.hapticLevel]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      const active = state === 'active';
      enabledRef.current = false;
      input.clear();
      setForeground(active);
      resetTouches(value => value + 1);
    });
    return () => subscription.remove();
  }, [input]);
  useEffect(() => {
    input.clear();
    return () => input.clear();
  }, [input, enabled, session]);

  // Visual feedback always works, even before the server/sensor handshake.
  // Only outgoing game input depends on the connection and app lifecycle.
  const surfaceInput = useMemo(() => ({
    touch: value => {
      if (enabledRef.current || value === null) input.touch(value);
    },
    button: (source, key, down) => {
      if (enabledRef.current || !down) input.button(source, key, down);
    },
  }), [input]);
  const warning = status !== 'conectado'
    ? (status === 'reemplazado' ? 'Otro celular eligió este jugador. Vuelve y elige uno libre.' : 'Conectando con el Mac…')
    : serverInfo.accessibility === false ? 'Habilita Accesibilidad para Terminal en el Mac.'
    : serverInfo.native === false ? 'El servidor no pudo activar el teclado del Mac.'
    : isKart ? sensors.error : null;
  const gestureKey = `${session}:${touchGeneration}:${enabled}`;

  return <View style={s.root}>
    <View style={s.header}>
      <Pressable onPress={() => { input.clear(); onBack(); }} style={s.headerButton}><Text style={s.text}>‹ Jugadores</Text></Pressable>
      <Text style={[s.player, { color: accent }]}>P{player} · {GAME_PROFILES[game].title} · {profile.name}</Text>
      <Text style={s.latency}>{rtt == null ? status : `${rtt} ms`}</Text>
      {isKart && <Pressable onPress={() => {
        // iOS can show a motion permission dialog. Android sensor access at
        // this rate needs no runtime permission; toggling GIRO starts the feed.
        if (!gyroOn && Platform.OS === 'ios') sensors.retry();
        setGyroOn(value => !value);
      }} style={[s.headerButton, gyroOn && s.selected]}>
        <Text style={s.text}>GIRO {gyroOn ? 'ON' : 'OFF'}</Text>
      </Pressable>}
      {isKart && gyroOn && <Pressable onPress={() => recalibrate(value => value + 1)} style={s.headerButton}><Text style={s.text}>Centrar</Text></Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="Cambiar mando" onPress={() => { input.clear(); resetTouches(value => value + 1); update({ controllerMode: classic ? 'adapted' : 'classic' }); }} style={s.headerButton}>
        <View style={s.controllerSwitch}>
          <MaterialCommunityIcons name={classic ? 'controller-classic' : 'gesture-tap-button'} size={15} color="#fff" />
          <Text style={s.text}>{classic ? 'Clásico' : 'Adaptado'}</Text>
        </View>
      </Pressable>
    </View>
    {warning && <Pressable style={s.warning} onPress={sensors.retry}><Text style={s.warningText}>{warning}</Text></Pressable>}
    <View style={s.body} pointerEvents={foreground && !paused ? 'auto' : 'none'}>
      {classic ? <ClassicController key={`classic:${gestureKey}`} send={message => {
        if (enabledRef.current || (message.t === 'btn' && !message.d) || (message.t === 'stick' && message.x === 0 && message.y === 0)) send(message);
      }} profile={profile} /> : <KartTouchSurface key={`${game}:${gestureKey}`} game={game} input={surfaceInput} accent={accent}
        swapAB={profile.swapAB} drifting={sensors.drifting} acceleratorLocked={acceleratorLocked} buttonScale={profile.buttonScale} />}
    </View>
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0d12', paddingHorizontal: 8 },
  header: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerButton: { paddingVertical: 9, paddingHorizontal: 10, borderRadius: 9, backgroundColor: '#222631' },
  controllerSwitch: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  selected: { backgroundColor: '#235c45' },
  text: { color: '#fff', fontSize: 12, fontWeight: '700' },
  player: { flex: 1, fontSize: 12, fontWeight: '800' },
  latency: { color: '#a0a5b8', fontSize: 11 },
  body: { flex: 1 },
  warning: { backgroundColor: '#473b1f', padding: 6, borderRadius: 8, marginBottom: 4 },
  warningText: { color: '#ffe2a5', fontSize: 12, textAlign: 'center' },
});
