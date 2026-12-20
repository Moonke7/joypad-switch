import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Key } from '@nut-tree-fork/nut-js';
import { MAPPINGS, PLAYER_IDS } from '../server/mappings.js';
import { toRyujinxKey } from '../tools/hid-key-table.mjs';
import { createSmashInput, smashLayout, GAME_ACTIONS } from '../app/src/controls/game-controls.js';
import { controllerLayout, createTouchSurface } from '../app/src/controls/touch-surface.js';

test('Los cuatro jugadores tienen teclas nativas y bindings distintos', () => {
  assert.deepEqual(PLAYER_IDS, [1, 2, 3, 4]);
  const used = new Set();
  const converted = new Set();
  for (const n of PLAYER_IDS) {
    const m = MAPPINGS[n];
    for (const key of ['a', 'b', 'x', 'y', 'l', 'r', 'zl', 'zr', 'plus', 'minus']) assert.ok(m.buttons[key]);
    assert.equal(Object.keys(m.sticks.L).length, 4);
    for (const key of [...Object.values(m.buttons), ...Object.values(m.sticks).flatMap(Object.values)]) {
      assert.notEqual(Key[key], undefined, key);
      assert.ok(!used.has(key), `Tecla compartida: ${key}`);
      const binding = toRyujinxKey(key);
      assert.notEqual(binding, 'Unbound');
      assert.ok(!converted.has(binding), `Binding compartido: ${binding}`);
      used.add(key);
      converted.add(binding);
    }
  }
});

test('Smash permite Golpe y Especial juntos, sin cancelación ni bloqueo de Kart', () => {
  const messages = [];
  const input = createSmashInput(m => messages.push(m));
  input.button('first', 'a', true);
  input.button('second', 'b', true);
  assert.deepEqual(messages, [{ t: 'btn', k: 'a', d: true }, { t: 'btn', k: 'b', d: true }]);
  input.button('first', 'a', false);
  assert.deepEqual(messages.at(-1), { t: 'btn', k: 'a', d: false });
  input.clear();
  assert.deepEqual(messages.slice(-2), [{ t: 'btn', k: 'b', d: false }, { t: 'stick', s: 'L', x: 0, y: 0 }]);
});

test('Smash combina fuentes por botón y libera todo al cancelar', () => {
  const messages = [];
  const input = createSmashInput(m => messages.push(m));
  input.button('one', 'r', true);
  input.button('two', 'r', true);
  input.button('one', 'r', false);
  assert.equal(messages.length, 1);
  input.touch({ x: 1, y: -1 });
  input.clear();
  assert.deepEqual(messages.slice(-2), [{ t: 'btn', k: 'r', d: false }, { t: 'stick', s: 'L', x: 0, y: 0 }]);
  input.clear();
  assert.equal(messages.filter(m => m.k === 'r' && !m.d).length, 1);
});

test('Las acciones tienen nombre y coinciden con el mapeo predeterminado', () => {
  assert.match(GAME_ACTIONS.smash.a, /Golpe.*A/);
  assert.match(GAME_ACTIONS.smash.b, /Especial.*B/);
  assert.match(GAME_ACTIONS.smash.x, /Salto.*X/);
  assert.match(GAME_ACTIONS.smash.l, /Agarre.*L/);
  assert.match(GAME_ACTIONS.smash.zr, /Escudo.*ZR/);
  assert.equal(smashLayout(740, 260).buttons.find(b => /Escudo/.test(b.label)).id, 'zr');
  assert.ok(controllerLayout(740, 260).buttons.some(b => b.id === 'r'));
});

test('Smash: hit targets dentro de pantalla y sin superposición', () => {
  for (const [w, h] of [[568, 180], [640, 190], [740, 260], [890, 330], [1024, 700]]) {
    for (const scale of [0.7, 1, 1.4]) {
      const layout = smashLayout(w, h, scale);
      const clicked = [];
      const surface = createTouchSurface({ onStick() {}, onVisual() {}, onButton(_s, key, down) { if (down) clicked.push(key); } });
      surface.layout(layout);
      for (const b of layout.buttons) {
        assert.ok(b.x >= w / 2 && b.y >= 0 && b.x + b.width <= w && b.y + b.height <= h, `${w}x${h}: ${b.id}`);
        clicked.length = 0;
        surface.start(1, b.x + b.width / 2, b.y + b.height / 2);
        assert.deepEqual(clicked, b.id === 'start' ? ['l', 'r'] : [b.id]);
        surface.end(1);
      }
      for (let i = 0; i < layout.buttons.length; i++) {
        for (const b of layout.buttons.slice(i + 1)) {
          const a = layout.buttons[i];
          const overlap = a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
          assert.ok(!overlap, `${w}x${h} escala ${scale}: ${a.id}/${b.id}`);
        }
      }
    }
  }
});

test('Smash: cinco bloques llenan la derecha en dos filas 35/65, sin depender de escala', () => {
  for (const [width, height] of [[568, 180], [640, 190], [740, 260], [890, 330], [1024, 700]]) {
    const layout = smashLayout(width, height);
    assert.deepEqual(smashLayout(width, height, 0.7), smashLayout(width, height, 1.4));
    const upper = ['l', 'zr'].map(id => layout.buttons.find(b => b.id === id));
    const lower = ['b', 'a', 'x'].map(id => layout.buttons.find(b => b.id === id));
    const right = b => b.x + b.width;
    assert.ok(Math.abs(upper[0].x - lower[0].x) < 0.001);
    assert.ok(Math.abs(right(upper[1]) - right(lower[2])) < 0.001);
    assert.ok(right(lower[2]) - lower[0].x > width / 2 * 0.95);
    assert.ok(Math.abs(upper[0].height / (upper[0].height + lower[0].height) - 0.35) < 0.001);
    assert.ok(height - lower[0].y - lower[0].height <= 8.001);
    for (const row of [upper, lower]) {
      for (const b of row) assert.equal(b.y, row[0].y);
      for (let i = 1; i < row.length; i++) assert.ok(row[i].x - right(row[i - 1]) <= 8.001);
    }
    const clicked = [];
    const surface = createTouchSurface({ onStick() {}, onVisual() {}, onButton(_s, key, down) { if (down) clicked.push(key); } });
    surface.layout(layout);
    for (const b of [...upper, ...lower]) {
      assert.ok(!b.circle);
      for (const [x, y] of [[b.x + 2, b.y + 2], [right(b) - 2, b.y + b.height - 2]]) {
        clicked.length = 0;
        surface.start(1, x, y);
        assert.deepEqual(clicked, [b.id]);
        surface.end(1);
      }
    }
  }
});

test('Smash: movimiento, salto y golpe simultáneos; clear suelta todo', () => {
  const messages = [];
  const input = createSmashInput(m => messages.push(m));
  const surface = createTouchSurface({ onStick: v => input.touch(v ? { x: v.x, y: v.y } : null),
    onButton: (...args) => input.button(...args), onVisual() {} });
  const layout = smashLayout(740, 260);
  surface.layout(layout);
  surface.start(0, 20, 100);
  surface.move(0, 80, 100);
  for (const [id, key] of [[1, 'a'], [2, 'x']]) {
    const b = layout.buttons.find(b => b.id === key);
    surface.start(id, b.x + b.width / 2, b.y + b.height / 2);
  }
  assert.ok(messages.some(m => m.t === 'stick' && m.x > 0));
  assert.ok(messages.some(m => m.k === 'a' && m.d));
  assert.ok(messages.some(m => m.k === 'x' && m.d));
  surface.clear();
  for (const key of ['a', 'x']) assert.ok(messages.some(m => m.k === key && !m.d));
  assert.ok(messages.some(m => m.t === 'stick' && m.x === 0 && m.y === 0));
});

test('Astris dry-run genera cuatro perfiles sin escribir preferencias', () => {
  const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'joypad-four-'));
  try {
    const path = join(dir, 'fixture.plist');
    const template = { playerIndex: 'Player1', backend: 'WindowKeyboard',
      leftJoycon: {}, rightJoycon: {}, leftJoyconStick: {}, rightJoyconStick: {} };
    const setup = spawnSync('python3', ['-c',
      'import plistlib,json,sys; plistlib.dump({"RyujinxOptions":json.dumps({"keepMe":True,"playerInputConfig":[json.loads(sys.stdin.read())]}).encode()},open(sys.argv[1],"wb"))', path],
    { input: JSON.stringify(template), encoding: 'utf8' });
    assert.equal(setup.status, 0, setup.stderr);
    const original = readFileSync(path);
    const result = spawnSync('python3', ['scripts/configure-astris.py', path, '--dry-run'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(path), original);
    const out = JSON.parse(result.stdout);
    assert.equal(out.keepMe, true);
    assert.equal(out.playerInputConfig.length, 4);
    for (const n of PLAYER_IDS) {
      const cfg = out.playerInputConfig.find(p => p.playerIndex === `Player${n}`);
      assert.equal(cfg.backend, 'WindowKeyboard');
      assert.equal(cfg.dsuSlot, n - 1);
      assert.equal(cfg.rightJoycon.buttonA, toRyujinxKey(MAPPINGS[n].buttons.a));
      assert.equal(cfg.leftJoyconStick.stickUp, toRyujinxKey(MAPPINGS[n].sticks.L.up));
    }
    // --check must catch disabled/missing players, without writing either.
    const check = spawnSync('python3', ['scripts/configure-astris.py', path, '--check'], { encoding: 'utf8' });
    assert.equal(check.status, 1);
    assert.match(check.stderr, /cuatro jugadores/);
    assert.deepEqual(readFileSync(path), original);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
