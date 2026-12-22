import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { configureEden, patchEdenConfig, configPath, hasEdenProcess } from "../server/eden-config.js";

const original = "[Controls]\r\nplayer_0_connected=true\r\nplayer_1_button_a=keyboard\r\nplayer_4_connected=false\r\n[UI]\r\nstyle=dark\r\n";
test("Eden configura P1–P4 sin alterar otras secciones ni P5", () => {
  const next = patchEdenConfig(original, 27000);
  for (let i = 0; i < 4; i++) {
    const mappings = next.split("\r\n").filter(l => l.startsWith("player_" + i + "_") && l.includes("engine:cemuhookudp"));
    assert.equal(mappings.length, 26);
    assert.ok(mappings.every(l => l.includes(`port:27000,pad:${i},`)));
    assert.ok(next.includes(`player_${i}_connected=true\r\n`));
  }
  assert.ok(next.includes("player_4_connected=false\r\n"));
  assert.equal(next, patchEdenConfig(next, 27000));
  assert.equal(patchEdenConfig(next, 26760, original), original);
  assert.throws(() => patchEdenConfig("[UI]"));
});

test("Eden abierto bloquea escrituras. El respaldo inicial permite restaurar solo controles", t => {
  const dir = mkdtempSync(join(tmpdir(), "eden-pad-"));
  t.after(() => rmSync(dir, {recursive:true,force:true}));
  const path = join(dir, "qt-config.ini");
  const opts = { path, running: () => false };
  writeFileSync(path, original);
  assert.throws(() => configureEden({path, running: () => true}), /Cierra Eden/);
  assert.equal(readFileSync(path, "utf8"), original);
  assert.equal(existsSync(path + ".joypad-backup"), false);
  assert.equal(configureEden(opts), true);
  assert.equal(configureEden(opts), false);
  configureEden({...opts, port:27000});
  assert.equal(readFileSync(path + ".joypad-backup", "utf8"), original);
  writeFileSync(path, readFileSync(path, "utf8").replace("style=dark","style=light"));
  configureEden({...opts, restore:true});
  assert.equal(readFileSync(path, "utf8"), original.replace("style=dark","style=light"));
});


test("Windows: rutas de Roaming, espacios y perfil portátil explícito", () => {
  const env = { APPDATA: String.raw`C:\Users\María Paz\AppData\Roaming` };
  const base = env.APPDATA + "\\eden";
  const standard = base + "\\config\\qt-config.ini";
  const legacy = base + "\\qt-config.ini";
  assert.equal(configPath(env, "win32", p => p === standard), standard);
  assert.equal(configPath(env, "win32", p => p === legacy), legacy);
  assert.throws(() => configPath(env, "win32", () => true), /EDEN_CONFIG/);
  assert.throws(() => configPath({}, "win32"), /APPDATA/);
  const portable = String.raw`D:\Mis juegos\Eden\user\config\qt-config.ini`;
  assert.equal(configPath({ EDEN_CONFIG: portable }, "win32"), portable);
  assert.equal(configPath({ XDG_CONFIG_HOME: "/tmp/Mis perfiles" }, "linux"), "/tmp/Mis perfiles/eden/qt-config.ini");
});

test("Windows y Linux detectan procesos Eden sin confundirlos con otros programas", () => {
  assert.ok(hasEdenProcess('"node.exe","123"\r\n"Eden.exe","321"\r\n', true));
  assert.ok(hasEdenProcess('"eden-windows-amd64.exe","321"', true));
  assert.ok(!hasEdenProcess('"edenpad.exe","123"\r\n"node.exe","321"', true));
  assert.ok(hasEdenProcess("bash\neden\n", false));
  assert.ok(!hasEdenProcess("bash\nnode\n", false));
});
