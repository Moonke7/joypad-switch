// Merge buttons held by different sources (touch and sensor). Releasing
// one source must not release another source's button.
export function createKartInput(send, { onAcceleratorLock = () => {}, schedule = setTimeout, cancel = clearTimeout } = {}) {
  const sources = new Map();
  let acceleratorLocked = false;
  let acceleratorTimer = null;
  // B wins even if A is still physically held. That contact must end before
  // a fresh press can accelerate again.
  const blockedAccelerators = new Set();
  const stopAcceleratorTimer = () => {
    if (acceleratorTimer !== null) cancel(acceleratorTimer);
    acceleratorTimer = null;
  };
  const lockAccelerator = value => {
    if (acceleratorLocked === value) return;
    acceleratorLocked = value;
    onAcceleratorLock(value);
  };
  const held = key => [...sources.values()].includes(key) || (key === 'a' && acceleratorLocked);
  let manual = null;
  let gyro = null;
  let lastStick = { x: null, y: null };
  const stick = () => {
    const value = manual || gyro || { x: 0, y: 0 };
    if (value.x === lastStick.x && value.y === lastStick.y) return;
    lastStick = value;
    send({ t: 'stick', s: 'L', ...value });
  };
  const api = {
    button(source, key, down) {
      const id = `${source}:${key}`;
      if (key === 'a' && blockedAccelerators.has(id)) {
        if (!down) blockedAccelerators.delete(id);
        return;
      }
      if (key === 'b' && down) {
        const accelerating = held('a');
        stopAcceleratorTimer();
        lockAccelerator(false);
        for (const [sourceId, button] of sources) {
          if (button !== 'a') continue;
          blockedAccelerators.add(sourceId);
          sources.delete(sourceId);
        }
        if (accelerating) send({ t: 'btn', k: 'a', d: false });
      }
      const wasDown = held(key);
      if (down) sources.set(id, key); else sources.delete(id);
      const isDown = held(key);
      if (key === 'a') {
        if (!isDown) stopAcceleratorTimer();
        else if (!wasDown && !acceleratorLocked) {
          acceleratorTimer = schedule(() => {
            acceleratorTimer = null;
            lockAccelerator(true);
          }, 2000);
        }
      }
      if (wasDown !== isDown) send({ t: 'btn', k: key, d: isDown });
    },
    touch(value) { manual = value; stick(); },
    gyro(value) { gyro = value; stick(); },
    clear() {
      stopAcceleratorTimer();
      const keys = new Set(sources.values());
      if (acceleratorLocked) keys.add('a');
      lockAccelerator(false);
      for (const key of keys) send({ t: 'btn', k: key, d: false });
      sources.clear();
      blockedAccelerators.clear();
      manual = gyro = null;
      lastStick = { x: null, y: null };
      stick();
    },
  };
  return api;
}
