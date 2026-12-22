// DSU uses PlayStation positions. Keep the Switch labels in the web UI.
const bits = [
  "minus", "lstick", "rstick", "plus", "dpad_up", "dpad_right", "dpad_down", "dpad_left",
  "zl", "zr", "l", "r", "x", "a", "b", "y", "home", "capture",
];
export const EDEN_MAP = { buttons: Object.fromEntries(bits.map((key, bit) => [key, bit])) };
const opposite = { dpad_up: "dpad_down", dpad_down: "dpad_up", dpad_left: "dpad_right", dpad_right: "dpad_left" };
const axis = value => Math.round((value + 1) * 127.5);
const still = { ax: 0, ay: 0, az: 0, gx: 0, gy: 0, gz: 0 };

export function createEdenPad(dsu, slot) {
  const held = new Set();
  const axes = [128, 128, 128, 128];
  let motion = still;
  let motionUntil = 0;

  function publish() {
    const now = performance.now();
    const buttons = bits.reduce((mask, name, i) => held.has(name) ? mask | (1 << i) : mask, 0);
    dsu.updateSlot(slot, {
      ...(now < motionUntil ? motion : still), ts: Math.round(now * 1000), buttons, axes,
    }, motion.orientation);
  }

  // Keep the pad discoverable even when the phone is idle or has no sensors.
  const timer = setInterval(publish, 16);
  timer.unref?.();
  publish();
  return {
    get buttons() { return [...held]; },
    get axes() { return [...axes]; },
    input(msg, orientation) {
      switch (msg.t) {
        case "btn":
          if (msg.d) {
            held.delete(opposite[msg.k]);
            held.add(msg.k);
          } else held.delete(msg.k);
          break;
        case "stick": {
          const i = msg.s === "L" ? 0 : 2;
          const dead = Math.hypot(msg.x, msg.y) < 0.08;
          axes[i] = dead ? 128 : axis(msg.x);
          axes[i + 1] = dead ? 128 : axis(-msg.y);
          break;
        }
        case "config":
          if (msg.motion !== false) return;
          motionUntil = 0;
          break;
        case "motion":
          motion = { ...msg, orientation };
          motionUntil = performance.now() + 150;
          return;
        default: return;
      }
      publish();
    },
    neutralize() {
      held.clear();
      axes.fill(128);
      motionUntil = 0;
      publish();
    },
    close() {
      clearInterval(timer);
      dsu.quiesceSlot(slot);
    },
  };
}

// Only incoming data counts. Sending pings does not prove the phone is alive.
export function createEdenHeartbeat(pad, now = () => performance.now()) {
  let last = now();
  let neutral = false;
  return {
    received() {
      last = now();
      neutral = false;
    },
    check() {
      const elapsed = now() - last;
      if (elapsed >= 5000) return "timeout";
      if (elapsed >= 1500 && !neutral) {
        pad.neutralize();
        neutral = true;
        return "neutral";
      }
      return "ping";
    },
  };
}
