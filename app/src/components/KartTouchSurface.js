import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { controllerLayout, createTouchSurface } from '../controls/touch-surface';
import { STICK_RADIUS } from '../controls/floating-stick';
import { haptic } from '../haptics';
import { GAME_ACTIONS, smashLayout } from '../controls/game-controls';
import { ACTIONS, ACTION_HINTS, GAME_PROFILES } from '../controls/games';

// One native responder owns the game surface. Every child is purely visual,
// so all touch coordinates are relative to this same untransformed View.
export default function KartTouchSurface({ input, accent, swapAB, drifting, acceleratorLocked, buttonScale = 1, game = 'kart' }) {
  const inputRef = useRef(input);
  inputRef.current = input;
  const mounted = useRef(true);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [stick, setStick] = useState(null);
  const [pressed, setPressed] = useState([]);
  const highlighted = acceleratorLocked ? [...pressed, 'a'] : pressed;
  const gameMode = GAME_PROFILES[game]?.mode ?? 'kart';
  const actions = ACTIONS[gameMode] ?? ACTIONS.kart;
  const hints = ACTION_HINTS[gameMode] ?? ACTION_HINTS.kart;
  const layout = useMemo(() => (gameMode === 'smash' ? smashLayout : controllerLayout)(size.width, size.height, buttonScale), [size, buttonScale, gameMode]);
  const router = useMemo(() => createTouchSurface({
    onStick: value => {
      inputRef.current.touch(value ? { x: value.x, y: value.y } : null);
      if (mounted.current) setStick(value);
    },
    onButton: (source, key, down) => {
      inputRef.current.button(source, key, down);
      if (down) haptic.light();
    },
    onVisual: value => { if (mounted.current) setPressed(value.buttons); },
  }), []);
  // Map labels + actual key together; source IDs stay unique per finger.
  const actualLayout = { ...layout, buttons: layout.buttons.map(b => {
    const id = gameMode === 'kart' && swapAB ? ({ a: 'b', b: 'a', x: 'y', y: 'x' }[b.id] || b.id) : b.id;
    const label = actions[id] ?? (gameMode === 'smash' ? GAME_ACTIONS.smash[id] : undefined) ?? b.label ?? '';
    return { ...b, id, label, hint: hints[id] };
  }) };
  router.layout(actualLayout);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; router.clear(); };
  }, [router]);
  const handle = phase => event => {
    const { changedTouches = [], touches = [] } = event.nativeEvent;
    router.handle(phase, changedTouches, touches);
  };

  return <View style={s.surface} collapsable={false}
    onLayout={event => {
      router.clear();
      const { width, height } = event.nativeEvent.layout;
      setSize({ width, height });
    }}
    onStartShouldSetResponder={() => true}
    onMoveShouldSetResponder={() => true}
    onResponderTerminationRequest={() => false}
    onResponderGrant={handle('start')}
    onResponderStart={handle('start')}
    onResponderMove={handle('move')}
    onResponderEnd={handle('end')}
    onResponderRelease={() => router.clear()}
    onResponderTerminate={() => router.clear()}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[s.left, { width: layout.leftWidth }]}>
        <Text style={[s.title, { color: accent }]}>{gameMode === 'smash' ? 'MOVIMIENTO' : 'DIRECCIÓN'}</Text>
        <Text style={s.hint}>Apoya el dedo en cualquier punto y desliza</Text>
        {drifting && <Text style={s.drifting}>DERRAPANDO</Text>}
        {acceleratorLocked && <Text style={s.drifting}>ACELERADOR FIJO · B PARA SOLTAR</Text>}
      </View>
      <View style={[s.right, { left: layout.leftWidth }]} />
      {stick && <View style={[s.ring, { borderColor: accent,
        left: stick.origin.x - 75, top: stick.origin.y - 75 }]}>
        <View style={[s.thumb, { backgroundColor: accent,
          transform: [{ translateX: stick.x * STICK_RADIUS }, { translateY: stick.y * STICK_RADIUS }] }]} />
      </View>}
      {actualLayout.buttons.map(b => <View key={b.id} style={[s.button, {
        left: b.x, top: b.y, width: b.width, height: b.height,
        borderRadius: b.circle ? b.width / 2 : 12,
      }, highlighted.includes(b.id) && { backgroundColor: accent, borderColor: '#fff' }]}>
        {actions[b.id] ? <>
          <MaterialCommunityIcons name={actions[b.id]} size={Math.max(17, Math.min(34, b.width * 0.34, b.height * 0.42))}
            color={highlighted.includes(b.id) ? '#10141c' : '#fff'} />
          <Text style={[s.actionLetter, highlighted.includes(b.id) && { color: '#10141c' }]}>{b.id.toUpperCase()}</Text>
        </> : <Text style={[s.buttonLabel, String(b.label ?? '').length > 1 && { fontSize: 12 }]}>{b.label ?? ''}</Text>}
      </View>)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  surface: { flex: 1, overflow: 'hidden', borderRadius: 16, backgroundColor: '#111720', marginBottom: 6 },
  left: { position: 'absolute', top: 0, bottom: 0, left: 0, padding: 24, alignItems: 'center', justifyContent: 'center' },
  right: { position: 'absolute', top: 0, bottom: 0, right: 0, backgroundColor: '#1b2330' },
  title: { fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  hint: { color: '#8f9bb0', fontSize: 12, textAlign: 'center', marginTop: 10, maxWidth: 230 },
  drifting: { marginTop: 18, color: '#7ef8bc', fontWeight: '800', fontSize: 12 },
  ring: { position: 'absolute', width: 150, height: 150, borderRadius: 75, borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 46, height: 46, borderRadius: 23 },
  button: { position: 'absolute', backgroundColor: '#303c50', borderWidth: 2, borderColor: '#4b5b76', alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontSize: 21, color: '#fff', fontWeight: '800', textAlign: 'center' },
  actionLetter: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontWeight: '900', marginTop: 2 },
  actionHint: { position: 'absolute', bottom: 5, color: 'rgba(255,255,255,0.75)', fontSize: 9, fontWeight: '700', textAlign: 'center' },
});
