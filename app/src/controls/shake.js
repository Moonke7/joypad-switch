// Tres impulsos fuertes que alternan dirección, no un único golpe ni giro.
export function createShakeDetector() {
  let previous = null;
  let count = 0;
  let started = 0;
  let lastPeak = 0;
  let lastSample = 0;
  let cooldownUntil = 0;
  let gravity = null;
  let warmupUntil = 0;
  return {
    reset() {
      previous = gravity = null;
      count = 0;
      lastSample = 0;
      cooldownUntil = warmupUntil = 0;
    },
    update(now, linear, includingGravity) {
      const gap = now - lastSample;
      if (!lastSample || gap > 200) {
        previous = gravity = null;
        count = 0;
        warmupUntil = now + 250;
      }
      lastSample = now;
      let v = linear;
      if (!v || !v.every(Number.isFinite)) {
        if (!includingGravity?.every(Number.isFinite)) return false;
        if (!gravity) gravity = [...includingGravity];
        const blend = 1 - Math.exp(-Math.min(gap, 100) / 250);
        gravity = gravity.map((g, i) => g + blend * (includingGravity[i] - g));
        v = includingGravity.map((a, i) => a - gravity[i]);
      }
      if (now < warmupUntil || now < cooldownUntil) return false;
      if (count && now - started > 650) { count = 0; previous = null; }
      const strength = Math.hypot(...v);
      if (strength < 8 || now - lastPeak < 65) return false;
      const direction = v.map(a => a / strength);
      if (previous && direction.reduce((dot, a, i) => dot + a * previous[i], 0) > -0.5) return false;
      if (!count) started = now;
      previous = direction;
      lastPeak = now;
      if (++count < 3) return false;
      count = 0;
      previous = null;
      cooldownUntil = now + 1200;
      return true;
    },
  };
}
