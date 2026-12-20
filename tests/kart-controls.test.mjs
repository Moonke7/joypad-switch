import test from 'node:test';
import assert from 'node:assert/strict';
import { createFloatingStick } from '../app/src/controls/floating-stick.js';
import { createKartInput } from '../app/src/controls/kart-input.js';
import { createFlatDriftDetector } from '../app/src/controls/flat-drift.js';
import { createShakeDetector } from '../app/src/controls/shake.js';
import { MAPPINGS } from '../server/mappings.js';
import { controllerLayout, createTouchSurface } from '../app/src/controls/touch-surface.js';

function acceleratorInput() {
  let now = 0;
  let nextId = 0;
  const timers = new Map();
  const messages = [], locks = [];
  const input = createKartInput(m => messages.push(m), {
    onAcceleratorLock: value => locks.push(value),
    schedule: (fn, delay) => { const id = ++nextId; timers.set(id, { fn, at: now + delay }); return id; },
    cancel: id => timers.delete(id),
  });
  return { input, messages, locks, advance(ms) {
    now += ms;
    for (const [id, timer] of timers) if (timer.at <= now) { timers.delete(id); timer.fn(); }
  } };
}

test('A se fija exactamente a los 2 segundos; soltar y tirar objetos no la suelta', () => {
  const { input, messages, locks, advance } = acceleratorInput();
  input.button('finger', 'a', true);
  advance(1999);
  assert.deepEqual(locks, []);
  advance(1);
  assert.deepEqual(locks, [true]);
  input.button('finger', 'a', false);
  input.button('item', 'zl', true);
  input.button('item', 'zl', false);
  input.button('finger', 'a', true);
  input.button('finger', 'a', false);
  assert.deepEqual(messages.filter(m => m.k === 'a'), [{ t: 'btn', k: 'a', d: true }]);
  input.button('brake', 'b', true);
  assert.deepEqual(messages.slice(-2), [{ t: 'btn', k: 'a', d: false }, { t: 'btn', k: 'b', d: true }]);
  assert.deepEqual(locks, [true, false]);
});

test('Soltar A antes de 2 segundos cancela el temporizador y no acumula pulsaciones', () => {
  const { input, messages, locks, advance } = acceleratorInput();
  input.button('finger', 'a', true);
  advance(1999);
  input.button('finger', 'a', false);
  advance(2000);
  assert.deepEqual(locks, []);
  assert.deepEqual(messages.at(-1), { t: 'btn', k: 'a', d: false });
  input.button('finger', 'a', true);
  advance(1);
  assert.deepEqual(locks, []);
  input.clear();
});

test('B cancela A incluso con el dedo apoyado y no se reactiva hasta una nueva pulsación', () => {
  const { input, messages, locks, advance } = acceleratorInput();
  input.button('finger', 'a', true);
  advance(2000);
  input.button('brake', 'b', true);
  input.button('brake', 'b', false);
  input.button('finger', 'a', true);
  advance(5000);
  assert.deepEqual(locks, [true, false]);
  assert.equal(messages.filter(m => m.k === 'a' && m.d).length, 1);
  input.button('finger', 'a', false);
  input.button('finger', 'a', true);
  assert.deepEqual(messages.at(-1), { t: 'btn', k: 'a', d: true });
  input.clear();
});

test('Salir o desconectar libera A fija y cancela cualquier bloqueo pendiente', () => {
  const { input, messages, locks, advance } = acceleratorInput();
  input.button('finger', 'a', true);
  advance(2000);
  input.button('finger', 'a', false);
  input.clear();
  assert.deepEqual(messages.find(m => m.k === 'a' && !m.d), { t: 'btn', k: 'a', d: false });
  assert.deepEqual(locks, [true, false]);
  input.button('finger', 'a', true);
  advance(1000);
  input.clear();
  advance(3000);
  assert.deepEqual(locks, [true, false]);
});

test('El centro nace donde toca el dedo, incluidos los bordes del panel', () => {
  const stick = createFloatingStick();
  assert.deepEqual(stick.begin(1, 4, 200), { origin: { x: 4, y: 200 }, x: 0, y: 0 });
  assert.equal(stick.move(1, 36, 200).x, 0.5);
  const edge = stick.move(1, 500, 500);
  assert.ok(Math.abs(Math.hypot(edge.x, edge.y) - 1) < 1e-9);
  stick.end(1);
  assert.deepEqual(stick.begin(2, 290, 5).origin, { x: 290, y: 5 });
  assert.equal(stick.move(2, 290, 5).x, 0);
});

test('Un segundo dedo no cambia el centro ni suelta el primer dedo', () => {
  const stick = createFloatingStick();
  stick.begin(7, 100, 100);
  assert.equal(stick.begin(8, 10, 10), null);
  assert.equal(stick.move(8, 60, 60), null);
  assert.equal(stick.end(8), false);
  assert.equal(stick.move(7, 164, 100).x, 1);
  assert.equal(stick.end(7), true);
  assert.equal(stick.move(7, 100, 100), null);
});

test('Joystick y aceleración se mantienen a la vez; soltar dirección no suelta A', () => {
  const messages = [];
  const input = createKartInput(m => messages.push(m));
  input.touch({ x: -1, y: 0 });
  input.button('touch', 'a', true);
  input.touch(null);
  assert.deepEqual(messages.at(-1), { t: 'stick', s: 'L', x: 0, y: 0 });
  assert.equal(messages.some(m => m.k === 'a' && !m.d), false);
  input.clear();
  assert.ok(messages.some(m => m.k === 'a' && !m.d));
});

test('El dedo tiene prioridad sobre GIRO y devuelve el control al soltar', () => {
  const messages = [];
  const input = createKartInput(m => messages.push(m));
  input.gyro({ x: 1, y: 0 });
  input.touch({ x: 0, y: 0 });
  input.gyro({ x: -1, y: 0 });
  assert.equal(messages.at(-1).x, 0);
  input.touch(null);
  assert.equal(messages.at(-1).x, -1);
});

test('Iniciar L+R no suelta el objeto que sigue mantenido con el dedo', () => {
  const messages = [];
  const input = createKartInput(m => messages.push(m));
  input.button('touch', 'l', true);
  input.button('start', 'l', true);
  input.button('start', 'r', true);
  input.button('start', 'l', false);
  input.button('start', 'r', false);
  assert.equal(messages.some(m => m.k === 'l' && !m.d), false);
  input.button('touch', 'l', false);
  assert.equal(messages.at(-1).k, 'l');
  assert.equal(messages.at(-1).d, false);
});

test('Plano mantiene derrape, levantar suelta; el margen no genera saltos', () => {
  const drift = createFlatDriftDetector();
  let time = 100;
  const hold = g => {
    let result;
    for (let i = 0; i < 40; i++, time += 20) result = drift.update(time, g, [0, 0, 0]);
    return result;
  };
  assert.equal(hold([0, 9.81, 0]), false);
  assert.equal(hold([0, 0, 9.81]), true);
  assert.equal(hold([0, 4.9, 8.5]), true);
  assert.equal(hold([0, 9.81, 0]), false);
  assert.equal(hold([0, 4.9, 8.5]), false);
});

test('Agitar requiere alternar, ignora impulso único y respeta la pausa', () => {
  const shake = createShakeDetector();
  for (let t = 100; t < 500; t += 20) shake.update(t, [0, 0, 0]);
  assert.equal(shake.update(500, [12, 0, 0]), false);
  assert.equal(shake.update(580, [12, 0, 0]), false);
  assert.equal(shake.update(660, [-12, 0, 0]), false);
  assert.equal(shake.update(740, [12, 0, 0]), true);
  for (let i = 0; i < 10; i++) assert.equal(shake.update(820 + i * 80, [i % 2 ? -12 : 12, 0, 0]), false);
});

test('Los jugadores no comparten teclas, tampoco cruceta y movimiento', () => {
  const keys = num => new Set([...Object.values(MAPPINGS[num].buttons),
    ...Object.values(MAPPINGS[num].sticks).flatMap(Object.values)]);
  const p1 = keys(1), p2 = keys(2);
  assert.deepEqual([...p1].filter(key => p2.has(key)), []);
});

function nativeSurface() {
  const messages = [];
  const visuals = [];
  const input = createKartInput(message => messages.push(message));
  const surface = createTouchSurface({
    onStick: value => input.touch(value ? { x: value.x, y: value.y } : null),
    onButton: (source, key, down) => input.button(source, key, down),
    onVisual: value => visuals.push(value),
  });
  const layout = controllerLayout(740, 260);
  surface.layout(layout);
  const finger = (id, x, y) => ({ identifier: id, locationX: x, locationY: y });
  const onButton = (id, key) => {
    const target = layout.buttons.find(b => b.id === key);
    return finger(id, target.x + target.width / 2, target.y + target.height / 2);
  };
  return { surface, input, messages, visuals, finger, onButton };
}

test('Eventos nativos: acelerar y dirigir simultáneamente sin cancelarse', () => {
  const { surface, messages, visuals, finger, onButton } = nativeSurface();
  const left = finger(0, 32, 110), a = onButton(1, 'a');
  surface.handle('start', [left], [left]);
  surface.handle('start', [left], [left]); // grant + start: primer contacto no se duplica
  surface.handle('start', [a], [left, a]);
  const moved = finger(0, 96, 110);
  surface.handle('move', [moved], [moved, a]);
  assert.ok(messages.some(m => m.t === 'stick' && m.x === 1));
  assert.deepEqual(visuals.at(-1).buttons, ['a']);
  assert.equal(messages.filter(m => m.k === 'a' && m.d).length, 1);
  assert.equal(messages.some(m => m.k === 'a' && !m.d), false);
  surface.handle('end', [moved], [a]);
  assert.equal(messages.at(-1).t, 'stick');
  assert.equal(messages.at(-1).x, 0);
  assert.equal(messages.some(m => m.k === 'a' && !m.d), false);
  surface.handle('end', [a], []);
  assert.deepEqual(messages.at(-1), { t: 'btn', k: 'a', d: false });
});

test('Dos dedos en un botón: soltar uno no interrumpe el otro', () => {
  const { surface, messages, onButton } = nativeSurface();
  const first = onButton(0, 'a'), second = onButton(1, 'a');
  surface.handle('start', [first, second], [first, second]);
  surface.handle('end', [first], [second]);
  assert.equal(messages.some(m => m.k === 'a' && !m.d), false);
  surface.handle('end', [second], []);
  assert.deepEqual(messages.at(-1), { t: 'btn', k: 'a', d: false });
});

test('El botón INICIAR mantiene L+R y cancelar libera ambos', () => {
  const { surface, messages, onButton } = nativeSurface();
  const start = onButton(4, 'start');
  surface.handle('start', [start], [start]);
  assert.ok(messages.some(m => m.k === 'l' && m.d));
  assert.ok(messages.some(m => m.k === 'r' && m.d));
  surface.clear();
  assert.ok(messages.some(m => m.k === 'l' && !m.d));
  assert.ok(messages.some(m => m.k === 'r' && !m.d));
});

test('Perder un evento de levantar dedo no deja el botón pegado', () => {
  const { surface, messages, finger, onButton } = nativeSurface();
  const a = onButton(1, 'a'), left = finger(0, 40, 80);
  surface.handle('start', [left, a], [left, a]);
  surface.handle('move', [left], [left]);
  assert.ok(messages.some(m => m.k === 'a' && !m.d));
});

test('Los botones visibles coinciden con las zonas táctiles en pantallas pequeñas', () => {
  for (const [w, h] of [[640, 190], [740, 260], [890, 330]]) {
    const { buttons } = controllerLayout(w, h);
    const clicked = [];
    const surface = createTouchSurface({ onStick() {}, onVisual() {}, onButton(_s, key, down) { if (down) clicked.push(key); } });
    surface.layout(controllerLayout(w, h));
    for (const b of buttons) {
      assert.ok(b.y >= 0 && b.y + b.height <= h);
      clicked.length = 0;
      surface.start(1, b.x + b.width / 2, b.y + b.height / 2);
      assert.deepEqual(clicked, b.id === 'start' ? ['l', 'r'] : [b.id]);
      surface.end(1);
    }
  }
});
