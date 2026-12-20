export const STICK_RADIUS = 64;

export function createFloatingStick(radius = STICK_RADIUS) {
  let touch = null;
  let origin = null;
  return {
    begin(id, x, y) {
      if (touch !== null) return null;
      touch = id;
      origin = { x, y };
      return { origin, x: 0, y: 0 };
    },
    move(id, x, y) {
      if (touch !== id || !origin) return null;
      const dx = x - origin.x;
      const dy = y - origin.y;
      const scale = Math.max(radius, Math.hypot(dx, dy));
      return { origin, x: dx / scale, y: dy / scale };
    },
    end(id) {
      if (id !== undefined && id !== touch) return false;
      const wasActive = touch !== null;
      touch = origin = null;
      return wasActive;
    },
  };
}
