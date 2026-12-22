import test from "node:test";
import assert from "node:assert/strict";
import { isPrivateAddress, createClientFilter } from "../server/validate.js";

test("Admite redes locales y direcciones IPv4 representadas en IPv6", () => {
  for (const ip of ["192.168.1.2", "10.2.3.4", "172.16.0.1", "172.31.255.254",
    "127.0.0.1", "169.254.2.3", "::1", "::ffff:192.168.1.2", "::ffff:c0a8:102",
    "fd42::1", "fe80::5%wlan0"]) assert.equal(isPrivateAddress(ip), true, ip);
});

test("Rechaza direcciones externas o inválidas", () => {
  for (const ip of ["", "192.168.invalid", "172.15.1.1", "172.32.1.1", "203.0.113.2",
    "::ffff:203.0.113.2", "2001:db8::1"]) assert.equal(isPrivateAddress(ip), false, ip);
});

test("Las excepciones se limitan a los teléfonos indicados", () => {
  const accepts = createClientFilter("100.70.0.4, 100.70.0.5");
  assert.equal(accepts("100.70.0.4"), true);
  assert.equal(accepts("100.70.0.5"), true);
  assert.equal(accepts("100.70.0.6"), false);
  assert.equal(createClientFilter()("100.70.0.4"), false);
  assert.throws(() => createClientFilter("0.0.0.0/0"));
});
