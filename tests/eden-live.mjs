// Loopback integration test. Never read or update the user's Eden profile.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { openSync, closeSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createSocket } from "node:dgram";
import { WebSocket } from "ws";
import { encodeDataRequest, decodeResponse } from "../server/dsu/packets.js";

test("Cuatro clientes web independientes hasta DSU y restauración del perfil", { timeout: 25000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), "Eden prueba "));
  const file = join(dir, "qt-config.ini");
  const original = "[Controls]\r\nplayer_1_connected=false\r\n[UI]\r\nstyle=dark\r\n";
  writeFileSync(file, original);
  const host = "127.0.0.1";
  const env = { ...process.env, EDEN_CONFIG: file, EDEN_AUTO_CONFIG: "1", PORT: "39481",
    DSU_PORT: "39482", TLS_KEY_FILE: "", TLS_CERT_FILE: "", EDEN_PHONE_IPS: "", EDEN_BIND: host };
  delete env.NODE_TEST_CONTEXT;
  const logFile = join(dir, "server.log");
  const fd = openSync(logFile, "w");
  const child = spawn(process.execPath, ["server/index.js", "--eden"], { env, stdio: ["ignore", fd, fd] });
  closeSync(fd);
  const exit = once(child, "exit");
  const logText = () => readFileSync(logFile, "utf8");
  const clients = [];
  const udp = createSocket("udp4");
  t.after(async () => {
    for (const client of clients) client.terminate();
    try { udp.close(); } catch {}
    if (child.exitCode === null) child.kill();
    await exit;
    rmSync(dir, { recursive: true, force: true });
  });

  for (let i = 0; i < 100 && !logText().includes("Ctrl+C") && child.exitCode === null; i++) await delay(100);
  const log = logText();
  if (!log.includes("Ctrl+C")) throw Error("No se inició el servidor (exit " + child.exitCode + "): " + log);
  const base = `${host}:${env.PORT}`;
  const status = await (await fetch("http://" + base + "/status")).json();
  assert.equal(status.targetApp, "Eden");
  assert.equal(status.dsu.port, Number(env.DSU_PORT));
  assert.equal(Object.keys(status.dsu.slots).length, 4);
  assert.match(await (await fetch("http://" + base)).text(), /class="eden"/);
  const config = readFileSync(file, "utf8");
  const received = new Map();
  udp.on("message", buf => {
    const data = decodeResponse(buf);
    if (data?.crcOk) received.set(data.slot, buf.readUInt16LE(36));
  });
  const expected = [8192, 16384, 4096, 32768];
  for (let slot = 0; slot < 4; slot++) {
    assert.ok(config.includes(`port:${env.DSU_PORT},pad:${slot},button:8192`), log);
    const client = new WebSocket(`ws://${base}/?p=${slot + 1}`);
    clients.push(client);
    await once(client, "open");
    client.send(JSON.stringify({ t: "btn", k: "abxy"[slot], d: true }));
    udp.send(encodeDataRequest(7, slot), Number(env.DSU_PORT), host);
  }
  for (let i = 0; i < 80 && expected.some((bits, n) => received.get(n) !== bits); i++) await delay(25);
  assert.deepEqual(expected.map((_, n) => received.get(n)), expected);
  for (const client of clients) client.close();
  child.kill();
  await exit;
  execFileSync(process.execPath, ["tools/eden-restore.mjs"], { env });
  assert.equal(readFileSync(file, "utf8"), original);
});
