import { useEffect, useRef, useState } from 'react';
import { DeviceMotion } from 'expo-sensors';
import { Linking, Platform } from 'react-native';
import { haptic } from '../haptics';
import { createShakeDetector } from './shake';
import { createFlatDriftDetector } from './flat-drift';

const vector = value => value ? [value.x, value.y, value.z] : null;

// All three features share one sensor subscription. Shake/flat drift never
// depend on whether motion steering is enabled.
export default function useKartSensors({ input, enabled, gyroOn, shakeItem, tiltDrift, session }) {
  const [error, setError] = useState(null);
  const [drifting, setDrifting] = useState(false);
  const [retry, setRetry] = useState(0);
  const [needsSettings, setNeedsSettings] = useState(false);
  const inputRef = useRef(input);
  inputRef.current = input;
  useEffect(() => {
    setDrifting(false);
    if (!enabled || !(gyroOn || shakeItem || tiltDrift)) return undefined;
    let alive = true;
    let sub;
    let pulse;
    let watchdog;
    let lastSample = -Infinity;
    let center = null;
    let wasDrifting = false;
    const shake = createShakeDetector();
    const drift = createFlatDriftDetector();
    const release = () => {
      clearTimeout(pulse);
      inputRef.current.button('shake', 'zl', false);
      inputRef.current.button('flat', 'r', false);
      inputRef.current.gyro(null);
      shake.reset();
      drift.reset();
      center = null;
      wasDrifting = false;
      if (alive) setDrifting(false);
    };
    (async () => {
      try {
        if (!await DeviceMotion.isAvailableAsync()) throw new Error('Este teléfono no ofrece sensores de movimiento.');
        // Android motion sensors need no runtime permission at this 50 Hz rate.
        // Expo Go does not include ACTIVITY_RECOGNITION, so querying it here
        // would falsely block DeviceMotion even though the hardware is usable.
        if (Platform.OS !== 'android') {
          let permission = await DeviceMotion.getPermissionsAsync();
          if (!permission.granted && retry > 0 && permission.canAskAgain !== false) {
            permission = await DeviceMotion.requestPermissionsAsync();
          }
          if (!alive) return;
          setNeedsSettings(permission.canAskAgain === false);
          if (!permission.granted) throw new Error('Sensores sin permiso: joystick y botones siguen funcionando. Toca aquí para autorizar el movimiento.');
        } else {
          setNeedsSettings(false);
        }
        if (!alive) return;
        setError(null);
        DeviceMotion.setUpdateInterval(20);
        sub = DeviceMotion.addListener(data => {
          if (!alive) return;
          const now = performance.now();
          if (now - lastSample < 18) return;
          lastSample = now;
          clearTimeout(watchdog);
          watchdog = setTimeout(release, 450);
          if (shakeItem && shake.update(now, vector(data.acceleration), vector(data.accelerationIncludingGravity))) {
            inputRef.current.button('shake', 'zl', true);
            clearTimeout(pulse);
            pulse = setTimeout(() => inputRef.current.button('shake', 'zl', false), 120);
            haptic.medium();
          }
          const flat = tiltDrift && drift.update(now, vector(data.accelerationIncludingGravity), vector(data.acceleration));
          if (flat !== wasDrifting) {
            wasDrifting = flat;
            inputRef.current.button('flat', 'r', flat);
            setDrifting(flat);
          }
          if (gyroOn && Number.isFinite(data.rotation?.alpha)) {
            // Expo's rotation angles are radians; the web controller uses °.
            const alpha = data.rotation.alpha * 180 / Math.PI;
            if (center === null) center = alpha;
            const raw = ((alpha - center + 540) % 360) - 180;
            const delta = Math.abs(raw) < 1 ? 0 : raw - Math.sign(raw);
            inputRef.current.gyro({ x: Math.max(-1, Math.min(1, -delta / 5)), y: 0 });
          }
        });
      } catch (e) {
        if (alive) setError(e.message || 'No se pudo activar el movimiento.');
      }
    })();
    return () => {
      alive = false;
      sub?.remove();
      clearTimeout(watchdog);
      release();
    };
  }, [enabled, gyroOn, shakeItem, tiltDrift, session, retry]);
  return { error, drifting: enabled && tiltDrift && drifting, retry: () => {
    if (needsSettings) Linking.openSettings().catch(() => {});
    else setRetry(v => v + 1);
  } };
}
