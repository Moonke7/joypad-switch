import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { createFloatingStick, STICK_RADIUS } from '../controls/floating-stick';

// One finger owns this entire panel until it lifts. Extra fingers never
// change its origin; the other half of the screen handles its own gestures.
export default function FloatingStick({ onInput, color }) {
  const input = useRef(onInput);
  input.current = onInput;
  const model = useRef(createFloatingStick()).current;
  const [origin, setOrigin] = useState(null);
  const thumb = useRef(new Animated.ValueXY()).current;
  const sample = (value) => {
    if (!value) return;
    thumb.setValue({ x: value.x * STICK_RADIUS, y: value.y * STICK_RADIUS });
    input.current({ x: value.x, y: value.y });
  };
  const release = useRef(null);
  release.current = (id) => {
    if (model.end(id)) {
      input.current(null);
      setOrigin(null);
      thumb.setValue({ x: 0, y: 0 });
    }
  };
  useEffect(() => () => {
    if (model.end()) input.current(null);
  }, [model]);

  const gesture = useMemo(() => Gesture.Manual()
    .runOnJS(true)
    .onTouchesDown((event, manager) => {
      for (const t of event.changedTouches) {
        const value = model.begin(t.id, t.x, t.y);
        if (value) {
          manager.activate();
          setOrigin(value.origin);
          sample(value);
          break;
        }
      }
    })
    .onTouchesMove((event) => {
      for (const t of event.allTouches) sample(model.move(t.id, t.x, t.y));
    })
    .onTouchesUp((event, manager) => {
      for (const t of event.changedTouches) release.current(t.id);
      if (event.numberOfTouches === 0) manager.end();
    })
    .onTouchesCancelled((_event, manager) => {
      release.current();
      manager.end();
    })
    .onFinalize(() => release.current()), [model]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={s.surface} collapsable={false} accessibilityLabel="Joystick: toca cualquier punto y desliza">
        <View pointerEvents="none" style={s.hint}>
          <Text style={[s.title, { color }]}>DIRECCIÓN</Text>
          <Text style={s.subtitle}>Apoya el dedo en cualquier punto y desliza</Text>
        </View>
        {origin && <View pointerEvents="none" style={[s.ring, { left: origin.x - 80, top: origin.y - 80, borderColor: color }]}>
          <Animated.View style={[s.thumb, { backgroundColor: color, transform: thumb.getTranslateTransform() }]} />
        </View>}
      </View>
    </GestureDetector>
  );
}

const s = StyleSheet.create({
  surface: { flex: 1, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.035)' },
  hint: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', padding: 25 },
  title: { fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  subtitle: { color: '#8f93a6', fontSize: 12, textAlign: 'center', marginTop: 10, maxWidth: 230 },
  ring: { position: 'absolute', width: 160, height: 160, borderRadius: 80, borderWidth: 2, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 48, height: 48, borderRadius: 24, opacity: 0.9 },
});
