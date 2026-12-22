import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createDsuServer } from "../server/dsu/server.js";
import { encodeDataRequest, encodeInfoRequest, decodeResponse } from "../server/dsu/packets.js";
import { EDEN_MAP, createEdenPad, createEdenHeartbeat } from "../server/eden.js";
import { validateMessage } from "../server/validate.js";

function setup(t) {
  const packets = [];
  const socket = Object.assign(new EventEmitter(), {
    bind(port, host, ready) { ready(); },
    send(buf) { packets.push(buf); },
    close() {},
  });
  const dsu = createDsuServer({ socket });
  const request = buf => socket.emit("message", buf, { address: "127.0.0.1", port: 45000 });
  const pads = Array.from({ length: 4 }, (_, slot) => {
    request(encodeDataRequest(1, slot));
    return createEdenPad(dsu, slot);
  });
  t.after(() => { pads.forEach(p => p.close()); dsu.close(); });
  function input(n, msg) {
    const parsed = validateMessage(msg, EDEN_MAP);
    assert.ok(parsed);
    pads[n].input(parsed, "landscape-right");
  }
  return { pads, packets, input, request };
}

test("Eden: cuatro mandos independientes, sin sensores", t => {
  const { packets, input, request } = setup(t);
  request(encodeInfoRequest(1, [0, 1, 2, 3]));
  assert.deepEqual(packets.slice(-4).map(p => p[21]), [2,2,2,2]);
  for (const [slot, k] of ["a","b","lstick","rstick"].entries()) {
    input(slot, { t: "btn", k, d: true });
    const p = packets.at(-1);
    assert.equal(p.length, 100);
    assert.ok(decodeResponse(p).crcOk);
    assert.equal(p[20], slot);
    assert.equal(p.readUInt16LE(36), [8192,16384,2,4][slot]);
    assert.deepEqual([...p.subarray(40,44)], [128,128,128,128]);
  }
});

test("Eden: diagonales, gatillos, botones especiales y liberación", t => {
  const { pads, packets, input, request } = setup(t);
  for (const k of ["dpad_up","dpad_down","dpad_right","zl","home","capture"])
    input(3, { t: "btn", k, d: true });
  input(3, { t: "stick", s: "L", x: -1, y: -1 });
  input(3, { t: "stick", s: "R", x: 0.5, y: 1 });
  input(3, { t: "config", motion: false });
  assert.deepEqual([...packets.at(-1).subarray(36,44)], [96,1,1,1,0,255,191,0]);
  assert.equal(packets.at(-1)[55], 255);
  pads[3].close();
  assert.deepEqual([...packets.at(-1).subarray(36,44)], [0,0,0,0,128,128,128,128]);
  request(encodeInfoRequest(1, [3]));
  assert.equal(packets.at(-1)[21], 0);
});

test("Eden: apagar GIRO conserva los botones y la emisión periódica", async t => {
  const { packets, input } = setup(t);
  input(0, { t: "motion", gx: 10, gy: 20, gz: 30, ax: 1, ay: 0, az: 0, ts: 100 });
  input(0, { t: "btn", k: "a", d: true });
  assert.notEqual(packets.at(-1).readFloatLE(88), 0);
  input(0, { t: "config", motion: false });
  packets.length = 0;
  await new Promise(resolve => setTimeout(resolve, 45));
  const p = packets.find(p => p[20] === 0);
  assert.equal(p.readFloatLE(88), 0);
  assert.equal(p[50], 255);
});

test("Eden: una pausa breve no desconecta, una prolongada suelta y permite recuperar", t => {
  const { pads, input, packets } = setup(t);
  let time = 0;
  const heartbeat = createEdenHeartbeat(pads[0], () => time);
  input(0, { t: "btn", k: "a", d: true });
  input(0, { t: "stick", s: "L", x: 1, y: 0 });
  time = 1000;
  assert.equal(heartbeat.check(), "ping");
  assert.equal(packets.at(-1)[50], 255);
  heartbeat.received();
  time = 2000;
  assert.equal(heartbeat.check(), "ping");
  time = 2500;
  assert.equal(heartbeat.check(), "neutral");
  assert.equal(packets.at(-1)[50], 0);
  assert.equal(packets.at(-1)[40], 128);
  time = 4000;
  heartbeat.received();
  input(0, { t: "btn", k: "a", d: true });
  assert.equal(heartbeat.check(), "ping");
  assert.equal(packets.at(-1)[50], 255);
  time = 9000;
  assert.equal(heartbeat.check(), "timeout");
});

test("Desconectar un celular deja el mando UDP visible y neutro para el siguiente", t => {
  const { pads, packets, input, request } = setup(t);
  input(1, { t: "btn", k: "a", d: true });
  pads[1].neutralize();
  const neutral = packets.at(-1);
  assert.equal(neutral[50], 0);
  request(encodeInfoRequest(1, [0,1,2,3]));
  assert.deepEqual(packets.slice(-4).map(p => p[21]), [2,2,2,2]);
  input(1, { t: "btn", k: "b", d: true });
  assert.equal(packets.at(-1)[20], 1);
  assert.ok(decodeResponse(packets.at(-1)).packetId > decodeResponse(neutral).packetId);
});
