import { readdirSync, existsSync, readFileSync, writeFileSync, renameSync, unlinkSync, realpathSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { posix, win32 } from "node:path";
import { randomUUID } from "node:crypto";

// Eden 0.2.1 Pro Controller bindings for the loopback DSU server.
const buttons = {
  a: 8192, b: 16384, x: 4096, y: 32768, lstick: 2, rstick: 4,
  l: 1024, r: 2048, zl: 256, zr: 512, plus: 8, minus: 1,
  dleft: 128, dup: 16, dright: 32, ddown: 64, slleft: 256, srleft: 512,
  home: 262144, screenshot: 524288, slright: 256, srright: 512,
};

function bindings(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Puerto DSU inválido");
  const values = new Map();
  function set(key, value) {
    values.set(key + "\\default", "false");
    values.set(key, String(value));
  }
  set("enable_udp_controller", true);
  set("udp_input_servers", "127.0.0.1:" + port);
  for (let slot = 0; slot < 4; slot++) {
    const prefix = "player_" + slot + "_";
    set(prefix + "type", 0);
    set(prefix + "connected", true);
    const base = `engine:cemuhookudp,guid:0000000000000000000000007f000001,port:${port},pad:${slot}`;
    const bind = (name, params) => set(prefix + name, `"${base},${params}"`);
    for (const [name, bit] of Object.entries(buttons)) bind("button_" + name, "button:" + bit);
    bind("lstick", "axis_x:0,axis_y:1");
    bind("rstick", "axis_x:2,axis_y:3");
    bind("motionleft", "motion:0");
    bind("motionright", "motion:0");
  }
  return values;
}

function controls(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex(line => line.trim() === "[Controls]");
  if (start < 0) throw Error("No se encontró [Controls] en qt-config.ini");
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("[")) end++;
  return { lines, start, end };
}

export function patchEdenConfig(text, port = 26760, restoreFrom) {
  const values = bindings(port);
  const keys = new Set(values.keys());
  const keyOf = line => line.split("=", 1)[0].trim();
  if (restoreFrom !== undefined) {
    const old = controls(restoreFrom);
    values.clear();
    for (const line of old.lines.slice(old.start + 1, old.end)) {
      if (keys.has(keyOf(line))) values.set(keyOf(line), line.slice(line.indexOf("=") + 1));
    }
  }
  const { lines, start, end } = controls(text);
  const section = [];
  for (const line of lines.slice(start + 1, end)) {
    const key = keyOf(line);
    if (!keys.has(key)) section.push(line);
    else if (values.has(key)) {
      section.push(key + "=" + values.get(key));
      values.delete(key);
    }
  }
  let insert = section.length;
  while (insert && !section[insert - 1].trim()) insert--;
  section.splice(insert, 0, ...Array.from(values, ([k,v]) => k + "=" + v));
  lines.splice(start + 1, end - start - 1, ...section);
  return lines.join(text.includes("\r\n") ? "\r\n" : "\n");
}

export function configPath(env = process.env, platform = process.platform, exists = existsSync) {
  if (env.EDEN_CONFIG) return env.EDEN_CONFIG;
  if (platform !== "win32") {
    return posix.join(env.XDG_CONFIG_HOME || posix.join(homedir(), ".config"), "eden", "qt-config.ini");
  }
  if (!env.APPDATA) throw Error("No se encontró APPDATA. Define EDEN_CONFIG.");
  const root = win32.join(env.APPDATA, "eden");
  const paths = [win32.join(root, "config", "qt-config.ini"), win32.join(root, "qt-config.ini")];
  const found = paths.filter(path => exists(path));
  if (found.length > 1) throw Error("Hay dos configuraciones de Eden. Elige una con EDEN_CONFIG.");
  return found[0] || paths[0];
}

export function hasEdenProcess(output, win) {
  return output.split(/\r?\n/).some(line => {
    const name = win ? line.match(/^"([^"]+)"/)?.[1] : line.trim();
    return !!name && /^eden(?:[._ -]|$)/i.test(name);
  });
}

function edenRunning() {
  // Linux exposes the same short process names as ps through /proc.
  if (process.platform === "linux" && existsSync("/proc/self/comm")) {
    return readdirSync("/proc").some(pid => {
      if (!/^\d+$/.test(pid)) return false;
      try {
        return hasEdenProcess(readFileSync("/proc/" + pid + "/comm", "utf8"), false);
      } catch (error) {
        if (["ENOENT", "ESRCH", "EACCES"].includes(error.code)) return false;
        throw error;
      }
    });
  }
  const win = process.platform === "win32";
  const options = { encoding: "utf8", windowsHide: true, timeout: 5000 };
  const output = win
    ? execFileSync(win32.join(process.env.SystemRoot, "System32", "tasklist.exe"), ["/FO", "CSV", "/NH"], options)
    : execFileSync("ps", ["-A", "-o", "comm="], options);
  return hasEdenProcess(output, win);
}

export function configureEden({ path = configPath(), port = 26760, restore = false, running = edenRunning } = {}) {
  const file = realpathSync(path);
  const backup = file + ".joypad-backup";
  const current = readFileSync(file, "utf8");
  const next = patchEdenConfig(current, port, restore ? readFileSync(backup, "utf8") : undefined);
  if (next === current) return false;
  if (running()) throw Error("Cierra Eden y vuelve a ejecutar el comando.");
  if (!restore && !existsSync(backup)) {
    writeFileSync(backup, current, { flag: "wx", mode: 0o600 });
    console.log("[eden] Respaldo:", backup);
  }
  const temp = file + "." + randomUUID();
  writeFileSync(temp, next, { flag: "wx", mode: 0o600 });
  try {
    if (readFileSync(file, "utf8") !== current) throw Error("La configuración cambió durante el ajuste.");
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
  return true;
}
