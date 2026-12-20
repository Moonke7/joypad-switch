// Semantic actions always refer to the default Nintendo in-game bindings.
export const GAME_ACTIONS = {
  kart: {
    a: '➤\nAcelerar · A', b: '■\nFrenar · B', x: '◉\nMirar atrás · X',
    y: '➤\nAcelerar · Y', l: '◆ Objeto · L', r: '↝ Derrapar · R',
  },
  smash: {
    a: '✊\nGolpe · A', b: '✦\nEspecial · B', x: '↑\nSalto · X',
    l: '✋\nAgarre · L', zr: '⬡\nEscudo · ZR',
  },
};

export function smashLayout(width, height) {
  const leftWidth = width / 2;
  if (width <= 0 || height <= 0) return { leftWidth, buttons: [] };
  const w = width - leftWidth;
  // Fill the right half rather than scaling isolated circles. Smash ignores
  // the saved button scale: both rows always use all available space.
  const gap = Math.min(8, w * 0.02, height * 0.025);
  const menuHeight = Math.min(32, height * 0.12);
  const top = gap + menuHeight + gap;
  const rowsHeight = height - top - gap * 2;
  const shoulderHeight = rowsHeight * 0.35;
  const lowerHeight = rowsHeight - shoulderHeight;
  const shoulderWidth = (w - gap * 3) / 2;
  const lowerWidth = (w - gap * 4) / 3;
  const lowerY = top + shoulderHeight + gap;
  const block = (id, column, y, buttonWidth, buttonHeight) => ({
    id, label: GAME_ACTIONS.smash[id],
    x: leftWidth + gap + column * (buttonWidth + gap),
    y, width: buttonWidth, height: buttonHeight,
  });
  return { leftWidth, buttons: [
    { id: 'minus', label: '−', x: leftWidth + gap, y: gap, width: w * 0.14, height: menuHeight },
    { id: 'start', label: 'INICIAR L + R', x: leftWidth + w * 0.23, y: gap, width: w * 0.54, height: menuHeight },
    { id: 'plus', label: 'Ⅱ Pausa', x: width - gap - w * 0.18, y: gap, width: w * 0.18, height: menuHeight },
    block('l', 0, top, shoulderWidth, shoulderHeight),
    block('zr', 1, top, shoulderWidth, shoulderHeight),
    block('b', 0, lowerY, lowerWidth, lowerHeight),
    block('a', 1, lowerY, lowerWidth, lowerHeight),
    block('x', 2, lowerY, lowerWidth, lowerHeight),
  ] };
}

// Smash must never inherit Kart's accelerator latch or B-cancels-A behavior.
export function createSmashInput(send) {
  const sources = new Map();
  const held = key => [...sources.values()].includes(key);
  return {
    button(source, key, down) {
      const id = `${source}:${key}`;
      const before = held(key);
      if (down) sources.set(id, key); else sources.delete(id);
      const after = held(key);
      if (before !== after) send({ t: 'btn', k: key, d: after });
    },
    touch(value) { send({ t: 'stick', s: 'L', ...(value || { x: 0, y: 0 }) }); },
    clear() {
      for (const key of new Set(sources.values())) send({ t: 'btn', k: key, d: false });
      sources.clear();
      send({ t: 'stick', s: 'L', x: 0, y: 0 });
    },
  };
}
