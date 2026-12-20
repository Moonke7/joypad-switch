import { createFloatingStick } from './floating-stick.js';

// Actual layout rectangles are also the hit targets. No transformed parent,
// expanded hitSlop or independent native recognizers to disagree with them.
export function controllerLayout(width, height, buttonScale = 1) {
  const leftWidth = width / 2;
  if (width <= 0 || height <= 0) return { leftWidth, buttons: [] };
  const rightWidth = width - leftWidth;
  const menuWidth = Math.min(48, rightWidth * 0.15);
  const menuHeight = Math.min(38, height * 0.14);
  const bottomHeight = Math.min(44, height * 0.17);
  const contentTop = menuHeight + 18;
  const contentBottom = height - bottomHeight - 18;
  const radius = Math.max(1, Math.min(32 * buttonScale, rightWidth * 0.105 * buttonScale, (contentBottom - contentTop) / 5.6));
  const centerX = leftWidth + rightWidth / 2;
  const centerY = (contentTop + contentBottom) / 2;
  const spacing = radius * 1.8;
  const circle = (id, label, x, y) => ({ id, label, circle: true,
    x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 });
  return { leftWidth, buttons: [
    circle('x', 'X', centerX, centerY - spacing),
    circle('y', 'Y', centerX - spacing, centerY),
    circle('a', 'A', centerX + spacing, centerY),
    circle('b', 'B', centerX, centerY + spacing),
    { id: 'minus', label: '−', x: leftWidth + 12, y: 8, width: menuWidth, height: menuHeight },
    { id: 'plus', label: '+', x: width - menuWidth - 12, y: 8, width: menuWidth, height: menuHeight },
    { id: 'start', label: 'INICIAR L + R', x: centerX - rightWidth * 0.21, y: 8,
      width: rightWidth * 0.42, height: menuHeight },
     { id: 'l', label: '◆ Objeto · L', x: leftWidth + rightWidth * 0.04,
       y: height - bottomHeight - 8, width: rightWidth * 0.44, height: bottomHeight },
     { id: 'r', label: '↝ Derrapar · R', x: leftWidth + rightWidth * 0.52,
       y: height - bottomHeight - 8, width: rightWidth * 0.44, height: bottomHeight },
  ] };
}

export function createTouchSurface({ onStick, onButton, onVisual }) {
  const stick = createFloatingStick();
  const touches = new Map();
  let layout = { leftWidth: 0, buttons: [] };
  const hit = (x, y) => layout.buttons.find(b => b.circle
    ? Math.hypot(x - b.x - b.width / 2, y - b.y - b.height / 2) <= b.width / 2
    : x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height)?.id ?? null;
  const visual = () => onVisual({ buttons: [...touches.values()].map(t => t.button).filter(Boolean) });
  const button = (id, key, down) => {
    if (!key) return;
    for (const k of key === 'start' ? ['l', 'r'] : [key]) onButton(`finger:${id}`, k, down);
  };
  const api = {
    layout(value) { layout = value; },
    start(id, x, y) {
      if (touches.has(id)) return;
      if (x < layout.leftWidth) {
        const value = stick.begin(id, x, y);
        touches.set(id, { side: value ? 'stick' : 'ignored' });
        if (value) onStick(value);
      } else {
        const key = hit(x, y);
        touches.set(id, { side: 'buttons', button: key });
        button(id, key, true);
        visual();
      }
    },
    move(id, x, y) {
      const touch = touches.get(id);
      if (touch?.side === 'stick') {
        const value = stick.move(id, x, y);
        if (value) onStick(value);
      } else if (touch?.side === 'buttons') {
        const key = hit(x, y);
        if (key !== touch.button) {
          button(id, touch.button, false);
          touch.button = key;
          button(id, key, true);
          visual();
        }
      }
    },
    end(id) {
      const touch = touches.get(id);
      if (touch?.side === 'stick' && stick.end(id)) onStick(null);
      if (touch?.button) button(id, touch.button, false);
      touches.delete(id);
      visual();
    },
    clear() {
      for (const id of [...touches.keys()]) api.end(id);
    },
    handle(phase, changed, remaining) {
      // React Native's identifier is stable for the lifetime of each finger.
      for (const touch of changed) {
        const { identifier: id, locationX: x, locationY: y } = touch;
        if (phase === 'start') api.start(id, x, y);
        else if (phase === 'move') api.move(id, x, y);
        else api.end(id);
      }
      // Recover from a missed end/cancel without leaving keys held.
      if (remaining) {
        const live = new Set(remaining.map(t => t.identifier));
        for (const id of [...touches.keys()]) if (!live.has(id)) api.end(id);
      }
    },
  };
  return api;
}
