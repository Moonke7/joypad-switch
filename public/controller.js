// El Control Super Pro Max — cliente PWA (Safari iOS 17+, vanilla JS, sin deps).
//
// Protocolo WS (el server hace la conversión stick→8 direcciones, SOCD, etc.):
//   → {t:'btn',k,d} · {t:'stick',s,x,y} crudos [-1,1] · {t:'config',...}
//   → {t:'ping',ts,rtt} cada 2s · {t:'motion',gx,gy,gz,ax,ay,az,ts} ~60Hz
//   ← {t:'hello'} · {t:'pong'} · {t:'focus'} · {t:'slots'} · {t:'accessibility'}

import { THEMES, DEFAULT_THEME, applyTheme } from "./themes.js";
import { haptic, setHapticMode, initHaptics } from "./haptics.js";
import { createShakeDetector } from "./shake.js";
import { createFlatDriftDetector } from "./flat-drift.js";
import { GAME_ACTIONS, smashLayout, createSmashInput } from "/controls/game-controls.js";
import { createTouchSurface } from "/controls/touch-surface.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const PLAYER_IDS = [1, 2, 3, 4];

for (const n of [3, 4]) {
  const card = $('[data-player="2"]').cloneNode(true);
  card.dataset.player = String(n);
  $('.card-player', card).textContent = `PLAYER ${n}`;
  for (const attr of ['data-card-name', 'data-card-dot', 'data-card-status']) {
    $(`[${attr}]`, card).setAttribute(attr, String(n));
  }
  $('.cards').append(card);
  const row = $('#name-2').parentElement.cloneNode(true);
  $('label', row).htmlFor = `name-${n}`;
  $('label', row).textContent = `Player ${n}`;
  $('input', row).id = `name-${n}`;
  $('#name-2').parentElement.parentElement.append(row);
}

// ─── Ajustes persistidos ────────────────────────────────────────────────────
const SETTINGS_KEY = "cspm-pwa-settings-v1";
const LEGACY_PLAYER_KEY = "switchpad.player";

const DEFAULT_SETTINGS = {
  player: null,
  game: 'kart',
  names: { 1: "Jugador 1", 2: "Jugador 2", 3: "Jugador 3", 4: "Jugador 4" },
  theme: DEFAULT_THEME,
  engage: 0.55,
  release: 0.4,
  swapAB: false,
  shakeItem: true,
  tiltDrift: true,
  haptics: "normal", // off | suave | normal | fuerte
};

function loadSettings() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(SETTINGS_KEY)); } catch { /* privado/corrupto */ }
  const s = {
    ...DEFAULT_SETTINGS,
    ...(raw && typeof raw === "object" ? raw : {}),
    names: { ...DEFAULT_SETTINGS.names, ...(raw && raw.names ? raw.names : {}) },
  };
  if (!THEMES[s.theme]) s.theme = DEFAULT_THEME;
  s.engage = clamp(Number(s.engage) || 0.55, 0.3, 0.9);
  s.release = clamp(Number(s.release) || 0.4, 0.1, s.engage - 0.05);
  s.swapAB = !!s.swapAB;
  s.shakeItem = s.shakeItem !== false;
  s.tiltDrift = s.tiltDrift !== false;
  if (!["off", "suave", "normal", "fuerte"].includes(s.haptics)) s.haptics = "normal";
  if (!PLAYER_IDS.includes(s.player)) {
    // migración desde la PWA v1
    const legacy = Number(localStorage.getItem(LEGACY_PLAYER_KEY));
    s.player = legacy === 1 || legacy === 2 ? legacy : null;
  }
  s.game = s.game === 'smash' ? 'smash' : 'kart';
  for (const n of PLAYER_IDS) {
    if (typeof s.names[n] !== "string" || !s.names[n].trim()) s.names[n] = `Jugador ${n}`;
    s.names[n] = s.names[n].slice(0, 14);
  }
  return s;
}

const settings = loadSettings();
const eden = document.documentElement.classList.contains("eden");
if (eden) {
  settings.game = "classic";
  document.title = "Eden · Mando";
  $(".brand-title").textContent = "EDEN";
  $(".game-picker").hidden = true;
  $("#slider-engage").closest(".set-section").hidden = true;
  for (const id of ["#drift-toggle", "#shake-toggle"]) {
    const row = $(id).closest(".set-row");
    row.hidden = true;
    row.nextElementSibling.hidden = true;
  }
  for (const el of $$(".tseg")) {
    const key = { sl: "lstick", sr: "rstick" }[el.dataset.tkey] ?? el.dataset.tkey;
    el.dataset.sendKey = key;
    el.textContent = { lstick: "L3", rstick: "R3" }[key] ?? key.toUpperCase();
    el.setAttribute("aria-label", el.textContent);
  }
}

function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* no-op */ }
}

// ─── Estado de runtime ──────────────────────────────────────────────────────
const state = {
  player: null,            // slot activo mientras el pad está visible
  wsStatus: "idle",        // idle | connecting | open | reconnecting
  rtt: null,
  motionOn: false,
  focusOk: true,
  focusApp: null,
  accessibilityOk: true,   // true | false | "unknown"
  nativeOk: true,          // false ⇒ nut-js no cargó en el Mac (modo log)
  orientation: "landscape-right",
};

// Pointers reclamados por un control con superficie propia (stick, d-pad,
// botones): el tracker global de hair-triggers los ignora.
const claimed = new Set();

// Resets duros de controles con estado interno propio (sticks, d-pad).
// Cada control registra aquí su limpieza para resetLocalControls().
const controlResets = [];

// ─── DOM ────────────────────────────────────────────────────────────────────
const elPicker = $("#picker");
const elPickerToast = $("#picker-toast");
const elPad = $("#pad");
const elRotate = $("#rotate-hint");
const elPillName = $("#pill-name");
const elBanner = $("#banner");
const elReconnect = $("#reconnect");
const elLatDot = $("#lat-dot");
const elLatMs = $("#lat-ms");
const elBtnMotion = $("#btn-motion");
const elSettings = $("#settings");

const padVisible = () => !elPad.hidden;
const settingsOpen = () => !elSettings.hidden;

// ─── WebSocket ──────────────────────────────────────────────────────────────
let ws = null;
let shouldReconnect = false;
let reconnectTimer = null;
let reconnectDelay = 300;
let pingTimer = null;

function send(obj) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try { ws.send(JSON.stringify(obj)); } catch { /* no-op */ }
  }
}

function setWsStatus(status) {
  state.wsStatus = status;
  // Overlay de reconexión: solo cuando el WS cayó (no en el primer intento)
  elReconnect.hidden = !(padVisible() && status === "reconnecting");
  // LED del slot parpadea si no hay conexión
  $$(".led.on", elPad).forEach((led) => led.classList.toggle("blink", status !== "open"));
  if (status !== "open") { state.rtt = null; updateLatency(); }
}

function wsConnect() {
  if (!state.player || !shouldReconnect) return;
  clearTimeout(reconnectTimer);
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  let socket;
  try {
    socket = new WebSocket(`${proto}//${location.host}/?p=${state.player}`);
  } catch {
    scheduleReconnect();
    return;
  }
  ws = socket;

  socket.addEventListener("open", () => {
    if (socket !== ws) return;
    setWsStatus("open");
    sendConfig();
    startPing();
    // El server hizo releaseAllForPlayer cuando cayó el WS anterior: nada
    // sigue presionado del lado del Mac. Se resetea el estado local para
    // que la UI no muestre botones/sticks retenidos que ya no existen.
    resetLocalControls();
  });

  socket.addEventListener("message", (ev) => {
    if (socket !== ws) return;
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg && typeof msg.t === "string") handleServerMessage(msg);
  });

  socket.addEventListener("close", (e) => {
    if (socket !== ws) return;
    ws = null;
    stopPing();
    if (e.code === 1008 && e.reason === "solo LAN") {
      shouldReconnect = false;
      showPicker();
      showPickerToast("IP rechazada. Revisa el QR de tu red y la terminal del PC.", 8000);
      return;
    }
    if (e.code === 4000 || e.code === 4001) {
      // Otro dispositivo tomó el slot: NO reconectar (si no, dos teléfonos
      // con el mismo slot guardado se expulsan mutuamente en ping-pong
      // infinito). De vuelta al picker, con aviso visible.
      shouldReconnect = false;
      showPicker();
      showPickerToast(e.code === 4001 ? "Jugador ocupado. Elige otro." : "Otro mando tomó tu slot");
      return;
    }
    if (shouldReconnect) {
      setWsStatus("reconnecting");
      scheduleReconnect();
    } else {
      setWsStatus("idle");
    }
  });

  socket.addEventListener("error", () => { /* close se encarga */ });
}

function scheduleReconnect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = setTimeout(wsConnect, eden ? reconnectDelay : 1500);
  reconnectDelay = Math.min(1500, reconnectDelay * 2);
}

function wsClose() {
  shouldReconnect = false;
  clearTimeout(reconnectTimer);
  stopPing();
  if (ws) {
    const s = ws;
    ws = null;
    try { s.close(); } catch { /* no-op */ }
  }
  setWsStatus("idle");
}

function startPing() {
  stopPing();
  const ping = () => send({ t: "ping", ts: Date.now(), rtt: state.rtt ?? undefined });
  ping();
  pingTimer = setInterval(ping, 2000);
}
function stopPing() {
  clearInterval(pingTimer);
  pingTimer = null;
}

function handleServerMessage(msg) {
  switch (msg.t) {
    case "hello":
      reconnectDelay = 300;
      state.accessibilityOk = msg.accessibility;
      // native:false ⇒ las teclas se imprimen en consola y no llegan a
      // Ryujinx (también con FORCE_LOG=1, donde el aviso es igual de cierto)
      state.nativeOk = msg.eden || msg.native !== false;
      state.focusOk = msg.focus ? !!msg.focus.ok : true;
      state.focusApp = (msg.focus && msg.focus.app) || null;
      updateBanner();
      break;
    case "pong": {
      const rtt = Date.now() - Number(msg.ts);
      if (Number.isFinite(rtt) && rtt >= 0 && rtt < 60000) {
        state.rtt = rtt;
        updateLatency();
      }
      break;
    }
    case "focus":
      state.focusOk = !!msg.ok;
      state.focusApp = msg.app || null;
      updateBanner();
      break;
    case "accessibility":
      state.accessibilityOk = !!msg.ok;
      updateBanner();
      break;
    case "slots":
      // los LEDs muestran solo el slot propio; nada que hacer aquí
      break;
  }
}

function sendConfig() {
  if (!state.player) return;
  send({
    t: "config",
    name: settings.names[state.player],
    theme: settings.theme,
    orientation: state.orientation,
    engage: settings.engage,
    release: settings.release,
    angularHysteresis: 11.25,
    motion: state.motionOn,
  });
}

// ─── Latencia (punto + número al tocar) ─────────────────────────────────────
function updateLatency() {
  const r = state.rtt;
  let cls = "lat-none";
  if (state.wsStatus === "open" && r != null) {
    cls = r < 25 ? "lat-ok" : r < 60 ? "lat-warn" : "lat-err";
  }
  elLatDot.className = `lat-dot ${cls}`;
  elLatMs.textContent = r == null ? "— ms" : `${r} ms`;
}

let latMsTimer = null;
$("#lat-btn").addEventListener("click", () => {
  haptic("light");
  elLatMs.classList.add("show");
  clearTimeout(latMsTimer);
  latMsTimer = setTimeout(() => elLatMs.classList.remove("show"), 2000);
});

// ─── Banner de estado (ámbar) ───────────────────────────────────────────────
let bannerFlashTimer = null;

function bannerMessage() {
  // Prioridad: accesibilidad > teclado nativo > foco
  if (state.accessibilityOk === false) {
    return "Falta el permiso de Accesibilidad en el Mac — mira la Terminal";
  }
  if (state.nativeOk === false) {
    return "El teclado nativo no cargó en el Mac — mira la Terminal (modo log)";
  }
  if (state.focusOk === false) {
    return "Haz click en la ventana del juego en el Mac antes de jugar";
  }
  return null;
}

function updateBanner() {
  if (bannerFlashTimer) return; // un flash temporal tiene prioridad
  const msg = bannerMessage();
  if (msg) {
    elBanner.textContent = msg;
    elBanner.classList.add("show");
  } else {
    elBanner.classList.remove("show");
  }
}

function flashBanner(msg, ms = 3000) {
  clearTimeout(bannerFlashTimer);
  elBanner.textContent = msg;
  elBanner.classList.add("show");
  bannerFlashTimer = setTimeout(() => {
    bannerFlashTimer = null;
    updateBanner();
  }, ms);
}

// ─── Botones de presión (ABXY, − + ⌂ captura) ──────────────────────────────
function bindPressButton(el, { level = "medium", getKey } = {}) {
  let pid = null;
  const key = getKey || (() => el.dataset.key);

  const press = (e) => {
    if (pid !== null) return;
    e.preventDefault();
    pid = e.pointerId;
    claimed.add(pid);
    try { el.setPointerCapture(pid); } catch { /* no-op */ }
    // Liberar la captura (también la IMPLÍCITA que iOS da al touch): con
    // captura activa los boundary events NO disparan, así que pointerleave
    // nunca llegaba → el botón quedaba retenido al deslizar fuera y la
    // adopción del dedo por los hair-triggers era inalcanzable. Sin captura,
    // pointerup con el dedo dentro sigue llegando al botón (target normal).
    try { el.releasePointerCapture(e.pointerId); } catch { /* no-op */ }
    el.classList.add("pressed");
    send({ t: "btn", k: key(), d: true });
    haptic(level);
  };

  const release = () => {
    if (pid === null) return;
    claimed.delete(pid);
    pid = null;
    el.classList.remove("pressed");
    send({ t: "btn", k: key(), d: false });
    haptic("light");
  };

  el.addEventListener("pointerdown", press);
  el.addEventListener("pointerup", (e) => { if (e.pointerId === pid) release(); });
  el.addEventListener("pointercancel", (e) => { if (e.pointerId === pid) release(); });
  // si el dedo se desliza fuera, se suelta el botón (y el pointer queda libre
  // para los hair-triggers)
  el.addEventListener("pointerleave", (e) => { if (e.pointerId === pid) release(); });
  el._forceRelease = release;
}

// ABXY con swap A/B·X/Y (intercambia name enviado + posición de etiqueta)
const FACE_LAYOUTS = {
  switch: { top: "x", left: "y", right: "a", bottom: "b" },
  xbox: { top: "y", left: "x", right: "b", bottom: "a" },
};

function applyFaceLayout() {
  const layout = settings.swapAB ? FACE_LAYOUTS.xbox : FACE_LAYOUTS.switch;
  $$(".face-btn", elPad).forEach((el) => {
    if (typeof el._forceRelease === "function") el._forceRelease();
    el.dataset.key = layout[el.dataset.pos];
    el.textContent = eden ? el.dataset.key.toUpperCase() : GAME_ACTIONS.kart[layout[el.dataset.pos]];
    el.setAttribute('aria-label', el.textContent);
  });
}

// ─── Sticks (knob sigue el dedo, modo flotante, snap-back) ──────────────────
const STICK_RADIUS = 55;
const STICK_THROTTLE_MS = 16;

function createStick(zone, stickId) {
  const thumb = $(".stick-thumb", zone);
  let pid = null;
  let ox = 0, oy = 0;
  let lastSend = 0;
  let trailTimer = null; // trailing-edge del throttle (último move descartado)

  const cancelTrail = () => {
    if (trailTimer !== null) { clearTimeout(trailTimer); trailTimer = null; }
  };

  const setThumb = (dx, dy, animate) => {
    thumb.style.transition = animate ? "" : "none"; // "" → vuelve a la transición del CSS
    thumb.style.transform = `translate(-50%, -50%) translate(${dx}px, ${dy}px)`;
  };

  zone.addEventListener("pointerdown", (e) => {
    if (pid !== null) return;
    e.preventDefault();
    pid = e.pointerId;
    claimed.add(pid);
    try { zone.setPointerCapture(pid); } catch { /* no-op */ }
    // Modo flotante: el centro lógico se recalibra donde apoyas el dedo
    ox = e.clientX;
    oy = e.clientY;
    zone.classList.add("active");
    setThumb(0, 0, false);
    lastSend = 0;
    cancelTrail(); // defensivo (un reset pudo soltar el pid sin pasar por end)
  });

  zone.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    let dx = e.clientX - ox;
    let dy = e.clientY - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }
    setThumb(dx, dy, false);
    const now = performance.now();
    if (now - lastSend >= STICK_THROTTLE_MS) {
      lastSend = now;
      cancelTrail(); // cualquier valor pendiente queda superado por este
      // crudo [-1,1]: la deadzone/histéresis viven en el stick-engine del server
      send({ t: "stick", s: stickId, x: dx / STICK_RADIUS, y: dy / STICK_RADIUS });
    } else {
      // Trailing-edge: si este move descartado resulta ser el ÚLTIMO (el dedo
      // se queda quieto), el server retendría un valor hasta 16ms viejo (puede
      // quedar bajo el engage con el knob visualmente pasado). Se programa su
      // emisión al expirar el throttle, cancelando la pendiente anterior.
      const x = dx / STICK_RADIUS;
      const y = dy / STICK_RADIUS;
      cancelTrail();
      trailTimer = setTimeout(() => {
        trailTimer = null;
        lastSend = performance.now();
        send({ t: "stick", s: stickId, x, y });
      }, STICK_THROTTLE_MS - (now - lastSend));
    }
  });

  const end = (e) => {
    if (e.pointerId !== pid) return;
    claimed.delete(pid);
    pid = null;
    zone.classList.remove("active");
    setThumb(0, 0, true); // snap-back animado (cubic-bezier con micro-overshoot)
    cancelTrail(); // que el trailing pendiente no pise el cero
    send({ t: "stick", s: stickId, x: 0, y: 0 }); // CERO inmediato, sin throttle
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);

  // Reset duro (reconexión): snap-back visual y se suelta el pointer activo
  // SIN mandar nada — el server ya soltó todo. El usuario re-presiona.
  controlResets.push(() => {
    cancelTrail(); // un trailing pendiente mandaría un valor viejo al server limpio
    if (pid !== null) { claimed.delete(pid); pid = null; }
    zone.classList.remove("active");
    setThumb(0, 0, true);
  });
}

// ─── D-pad unificado (1 superficie, 8 sectores de 45°, rolling) ─────────────
const DPAD_DEADZONE_PX = 14;
const DPAD_SECTORS = [
  ["right"], ["right", "down"], ["down"], ["down", "left"],
  ["left"], ["left", "up"], ["up"], ["up", "right"],
];

function createDpad(surface) {
  const btns = {};
  $$(".dpad-btn", surface).forEach((b) => { btns[b.dataset.dir] = b; });

  let pid = null;
  let rect = null;
  const held = new Set();

  const dirsAt = (x, y) => {
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    if (Math.hypot(dx, dy) < DPAD_DEADZONE_PX) return [];
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI; // 0° = derecha
    const sector = ((Math.round(ang / 45) % 8) + 8) % 8;
    return DPAD_SECTORS[sector];
  };

  const apply = (wantArr) => {
    const want = new Set(wantArr);
    let changed = false;
    for (const dir of Array.from(held)) {
      if (!want.has(dir)) {
        held.delete(dir);
        btns[dir].classList.remove("pressed");
        send({ t: "btn", k: `dpad_${dir}`, d: false });
        changed = true;
      }
    }
    for (const dir of want) {
      if (!held.has(dir)) {
        held.add(dir);
        btns[dir].classList.add("pressed");
        send({ t: "btn", k: `dpad_${dir}`, d: true });
        changed = true;
      }
    }
    if (changed && held.size) haptic("light");
  };

  surface.addEventListener("pointerdown", (e) => {
    if (pid !== null) return;
    e.preventDefault();
    pid = e.pointerId;
    claimed.add(pid);
    try { surface.setPointerCapture(pid); } catch { /* no-op */ }
    rect = surface.getBoundingClientRect();
    apply(dirsAt(e.clientX, e.clientY));
  });

  surface.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    apply(dirsAt(e.clientX, e.clientY)); // rolling sin levantar el dedo
  });

  const end = (e) => {
    if (e.pointerId !== pid) return;
    apply([]);
    claimed.delete(pid);
    pid = null;
  };
  surface.addEventListener("pointerup", end);
  surface.addEventListener("pointercancel", end);

  // Reset duro (reconexión): limpia held + visual SIN mandar nada — el
  // server ya soltó todo del lado del Mac.
  controlResets.push(() => {
    for (const dir of held) btns[dir].classList.remove("pressed");
    held.clear();
    if (pid !== null) { claimed.delete(pid); pid = null; }
  });
}

// ─── Hair triggers (barras SL/L/ZL · SR/R/ZR) ───────────────────────────────
// Superficie única por barra con hit-testing por frames cacheados: un dedo que
// ENTRA deslizando activa el segmento, y se puede rodar L↔ZL sin levantar.
const triggerSegs = $$(".tseg", elPad).map((el) => ({
  el,
  // El botón visible R usa L (objeto en Mario Kart) para ambos jugadores.
  key: el.dataset.sendKey || el.dataset.tkey,
  rect: null,
  count: 0,
}));
const triggerPointers = new Map(); // pointerId → seg | null

function cacheTriggerRects() {
  for (const seg of triggerSegs) {
    const r = seg.el.getBoundingClientRect();
    if (!r.width) { seg.rect = null; continue; }
    // slop vertical generoso (los pulgares llegan desde abajo)
    seg.rect = { left: r.left - 3, right: r.right + 3, top: r.top - 14, bottom: r.bottom + 14 };
  }
}

function segAt(x, y) {
  for (const seg of triggerSegs) {
    const r = seg.rect;
    if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return seg;
  }
  return null;
}

function triggerPress(seg) {
  seg.count++;
  if (seg.count === 1) {
    seg.el.classList.add("pressed");
    send({ t: "btn", k: seg.key, d: true });
    haptic(seg.key === "zl" || seg.key === "zr" ? "heavy" : "light");
  }
}

function triggerRelease(seg) {
  seg.count = Math.max(0, seg.count - 1);
  if (seg.count === 0) {
    seg.el.classList.remove("pressed");
    send({ t: "btn", k: seg.key, d: false });
  }
}

function triggerTrackMove(e) {
  const prev = triggerPointers.get(e.pointerId);
  const seg = segAt(e.clientX, e.clientY);
  if (seg === prev) return;
  if (prev) triggerRelease(prev);
  if (seg) triggerPress(seg);
  triggerPointers.set(e.pointerId, seg);
}

document.addEventListener("pointerdown", (e) => {
  if (!padVisible() || settingsOpen()) return;
  if (claimed.has(e.pointerId)) return;
  const seg = segAt(e.clientX, e.clientY);
  triggerPointers.set(e.pointerId, seg);
  if (seg) triggerPress(seg);
});

document.addEventListener("pointermove", (e) => {
  if (claimed.has(e.pointerId)) {
    // un control con superficie propia es dueño de este dedo
    const prev = triggerPointers.get(e.pointerId);
    if (prev) triggerRelease(prev);
    triggerPointers.delete(e.pointerId);
    return;
  }
  if (triggerPointers.has(e.pointerId)) {
    triggerTrackMove(e);
    return;
  }
  // dedo liberado por un botón (slide-off): adoptarlo si sigue apoyado
  if (!padVisible() || settingsOpen()) return;
  if (e.pointerType === "touch" || e.buttons) {
    const seg = segAt(e.clientX, e.clientY);
    triggerPointers.set(e.pointerId, seg);
    if (seg) triggerPress(seg);
  }
});

function triggerTrackEnd(e) {
  const prev = triggerPointers.get(e.pointerId);
  if (prev) triggerRelease(prev);
  triggerPointers.delete(e.pointerId);
  claimed.delete(e.pointerId); // limpieza defensiva global
}
document.addEventListener("pointerup", triggerTrackEnd);
document.addEventListener("pointercancel", triggerTrackEnd);

function releaseAllTriggers() {
  for (const seg of triggerSegs) {
    if (seg.count > 0) {
      seg.count = 0;
      seg.el.classList.remove("pressed");
      send({ t: "btn", k: seg.key, d: false });
    }
  }
  triggerPointers.clear();
}

// Release total del estado local tras (re)conectar: el server suelta todas
// las teclas del slot en cada caída (releaseAllForPlayer), así que aquí solo
// hay que poner la UI y el tracking en cero para que sean coherentes. Los
// d:false que emiten releaseAllTriggers/_forceRelease son inofensivos (el
// server ignora releases de teclas no presionadas).
function resetLocalControls() {
  if (eden) {
    for (const s of ["L", "R"]) send({ t: "stick", s, x: 0, y: 0 });
    for (const dir of ["up", "right", "down", "left"]) {
      send({ t: "btn", k: "dpad_" + dir, d: false });
    }
  }
  clearTiltDrift();
  releaseAllTriggers();
  $$(".face-btn, .sym-btn", elPad).forEach((el) => {
    if (typeof el._forceRelease === "function") el._forceRelease();
  });
  for (const reset of controlResets) reset();
  claimed.clear(); // pointers huérfanos: los hair-triggers podrán adoptarlos
}

// ─── Motion (GIRO → DSU vía server) ─────────────────────────────────────────
// Marco DEVICE estilo CoreMotion: plano boca arriba ⇒ az ≈ -1g. Safari da
// z ≈ +9.81 en accelerationIncludingGravity → dividir los 3 ejes entre
// -9.80665. rotationRate ya viene en °/s: gx=beta(X), gy=gamma(Y), gz=alpha(Z).
const G_TO_CM = -9.80665;
const MOTION_MIN_INTERVAL_MS = 14; // ~70Hz máx (margen bajo el rate limit)

let motionHandler = null;
let motionAccessGranted = false;
let orientationHandler = null;
let tiltCenter = 0;
let lastMotionTs = 0;
const motionDebug = { ax: null, ay: null, az: null };
const shakeDetector = createShakeDetector();
const flatDriftDetector = createFlatDriftDetector();
let driftSocket = null;
let driftSafetyTimer = null;

function clearTiltDrift() {
  clearTimeout(driftSafetyTimer);
  if (driftSocket && driftSocket === ws) send({ t: "btn", k: "r", d: false });
  driftSocket = null;
  flatDriftDetector.reset();
}

function processTiltDrift(e, now) {
  if (settings.game !== 'kart' || !settings.tiltDrift || !padVisible() || settingsOpen() ||
      document.visibilityState !== "visible" || state.wsStatus !== "open") {
    clearTiltDrift();
    return;
  }
  const vector = a => a ? [a.x, a.y, a.z] : null;
  const active = flatDriftDetector.update(now, vector(e.accelerationIncludingGravity), vector(e.acceleration));
  if (driftSocket && (driftSocket !== ws || !active)) {
    if (driftSocket === ws) send({ t: "btn", k: "r", d: false });
    driftSocket = null;
  }
  clearTimeout(driftSafetyTimer);
  if (active) {
    if (!driftSocket) {
      driftSocket = ws;
      send({ t: "btn", k: "r", d: true });
    }
    // No dejar el derrape pegado si el sensor deja de emitir eventos.
    driftSafetyTimer = setTimeout(clearTiltDrift, 450);
  }
}
let shakeReleaseTimer = null;
let shakeSocket = null;

function releaseShakeItem() {
  clearTimeout(shakeReleaseTimer);
  shakeReleaseTimer = null;
  if (shakeSocket === ws) send({ t: "btn", k: "zl", d: false });
  shakeSocket = null;
}

function processShake(e, now) {
  if (settings.game !== 'kart' || !settings.shakeItem || !padVisible() || settingsOpen() ||
      document.visibilityState !== "visible" || state.wsStatus !== "open") {
    shakeDetector.reset();
    return;
  }
  const vector = a => a ? [a.x, a.y, a.z] : null;
  if (!shakeDetector.update(now, vector(e.acceleration), vector(e.accelerationIncludingGravity))) return;
  // ZL también usa el objeto y no interfiere con el botón R táctil (L).
  shakeSocket = ws;
  send({ t: "btn", k: "zl", d: true });
  shakeReleaseTimer = setTimeout(releaseShakeItem, 120);
  haptic("medium");
}

function onDeviceMotion(e) {
  const now = performance.now();
  if (now - lastMotionTs < MOTION_MIN_INTERVAL_MS) return;
  lastMotionTs = now;
  processShake(e, now);
  processTiltDrift(e, now);
  // Agitar usa el acelerómetro aun con GIRO apagado, sin enviar dirección
  // ni datos DSU al emulador en ese caso.
  if (!state.motionOn) return;
  const acc = e.accelerationIncludingGravity;
  if (!acc) return;
  const rot = e.rotationRate;
  const ax = (acc.x || 0) / G_TO_CM;
  const ay = (acc.y || 0) / G_TO_CM;
  const az = (acc.z || 0) / G_TO_CM;
  const gx = (rot && rot.beta) || 0;
  const gy = (rot && rot.gamma) || 0;
  const gz = (rot && rot.alpha) || 0;
  motionDebug.ax = ax;
  motionDebug.ay = ay;
  motionDebug.az = az;
  send({ t: "motion", gx, gy, gz, ax, ay, az, ts: Math.round(now * 1000) });
}

function syncMotionListener() {
  const needed = eden ? motionAccessGranted && padVisible() && state.motionOn : settings.game === 'kart' && motionAccessGranted && padVisible() && (state.motionOn || settings.shakeItem || settings.tiltDrift);
  if (needed && !motionHandler) {
    lastMotionTs = 0;
    shakeDetector.reset();
    motionHandler = onDeviceMotion;
    window.addEventListener("devicemotion", motionHandler);
  } else if (!needed && motionHandler) {
    window.removeEventListener("devicemotion", motionHandler);
    motionHandler = null;
    clearTiltDrift();
    releaseShakeItem();
    shakeDetector.reset();
  }
}

function stopMotion() {
  if (orientationHandler) {
    window.removeEventListener("deviceorientation", orientationHandler);
    orientationHandler = null;
    send({ t: "stick", s: "L", x: 0, y: 0 });
  }
  state.motionOn = false;
  syncMotionListener();
  motionDebug.ax = motionDebug.ay = motionDebug.az = null;
  elBtnMotion.classList.remove("on");
  elPad.classList.remove("gyro-on");
  elBtnMotion.setAttribute("aria-pressed", "false");
}

async function requestMotionAccess() {
  if (motionAccessGranted) return true;
  // iOS BLOQUEA los sensores de movimiento en páginas http (contexto no
  // seguro): requestPermission ni existe y devicemotion jamás dispara.
  // Antes el botón se encendía y no pasaba nada — mejor decir la verdad.
  if (!window.isSecureContext) {
    flashBanner("Los controles por movimiento necesitan HTTPS. Abre el enlace seguro del servidor.");
    return false;
  }
  if (typeof DeviceMotionEvent === "undefined") {
    flashBanner("Este navegador no ofrece sensores de movimiento.");
    return false;
  }
  // iOS exige pedir permiso dentro de un gesto del usuario
  try {
    if (typeof DeviceMotionEvent !== "undefined" &&
        typeof DeviceMotionEvent.requestPermission === "function") {
      const res = await DeviceMotionEvent.requestPermission();
      if (res !== "granted") {
        flashBanner("Permiso de movimiento denegado — actívalo en Ajustes de Safari");
        return false;
      }
    }
  } catch {
    flashBanner("No se pudo pedir el permiso de movimiento");
    return false;
  }
  motionAccessGranted = true;
  return true;
}

async function startControllerSensors() {
  if (settings.game !== 'kart' || !(settings.shakeItem || settings.tiltDrift) || !padVisible()) return;
  if (await requestMotionAccess()) syncMotionListener();
}

async function toggleMotion() {
  haptic("light");
  if (state.motionOn) {
    stopMotion();
    sendConfig();
    return;
  }
  if (!await requestMotionAccess() || !padVisible()) return;
  state.motionOn = true;
  elPad.classList.add("gyro-on");
  // Giro del teléfono en su propio plano (eje alpha), como un volante.
  // Se calibra la posición neutra al primer evento tras tocar GIRO.
  syncMotionListener();
  orientationHandler = (e) => {
    if (e.alpha == null) return;
    if (orientationHandler.center == null) orientationHandler.center = e.alpha;
    // Delta circular para cruzar 0°/360° sin un salto brusco. Compensa la
    // vibración del sensor con una zona muerta pequeña y alinea el giro
    // antihorario (teléfono hacia la izquierda) con la dirección izquierda.
    const raw = ((e.alpha - orientationHandler.center + 540) % 360) - 180;
    const delta = Math.abs(raw) < 1 ? 0 : raw - Math.sign(raw);
    // Sensibilidad ajustada para llegar a la zona de activación del stick
    // (~0.55) con unos 3–4° de giro, para responder con un movimiento corto.
    const steer = clamp(-delta / 5, -1, 1);
    send({ t: "stick", s: "L", x: steer, y: 0 });
  };
  if (!eden) window.addEventListener("deviceorientation", orientationHandler);
  elBtnMotion.classList.add("on");
  elBtnMotion.setAttribute("aria-pressed", "true");
  sendConfig();
}

elBtnMotion.addEventListener("click", toggleMotion);

// ─── Orientación ────────────────────────────────────────────────────────────
function computeOrientation() {
  const type = (screen.orientation && screen.orientation.type) || "";
  if (type === "landscape-primary") return "landscape-right";
  if (type === "landscape-secondary") return "landscape-left";
  if (window.orientation === 90) return "landscape-right";
  if (window.orientation === -90) return "landscape-left";
  return "landscape-right";
}

function checkRotateHint() {
  const portrait = window.innerHeight > window.innerWidth;
  elRotate.hidden = !(padVisible() && portrait);
}

function onOrientationOrResize() {
  const prev = state.orientation;
  state.orientation = computeOrientation();
  checkRotateHint();
  requestAnimationFrame(cacheTriggerRects);
  if (prev !== state.orientation) sendConfig();
}
window.addEventListener("resize", onOrientationOrResize);
window.addEventListener("orientationchange", () => setTimeout(onOrientationOrResize, 120));
if (screen.orientation && typeof screen.orientation.addEventListener === "function") {
  screen.orientation.addEventListener("change", () => setTimeout(onOrientationOrResize, 120));
}

// ─── Wake lock ──────────────────────────────────────────────────────────────
let wakeLock = null;
async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try { wakeLock = await navigator.wakeLock.request("screen"); } catch { /* no-op */ }
}
function releaseWakeLock() {
  try { wakeLock && wakeLock.release(); } catch { /* no-op */ }
  wakeLock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    if (padVisible()) requestWakeLock();
    requestAnimationFrame(cacheTriggerRects);
  } else {
    if (eden) resetLocalControls();
    clearTiltDrift();
    releaseShakeItem();
    shakeDetector.reset();
  }
});

// ─── Picker: tarjetas + /status cada 3s ─────────────────────────────────────
const smashSurface = $('#smash-surface');
const smashInput = createSmashInput(send);
const smashRouter = createTouchSurface({
  onStick(value) {
    smashInput.touch(value ? { x: value.x, y: value.y } : null);
    const thumb = $('.smash-thumb', smashSurface);
    if (thumb) {
      thumb.hidden = !value;
      if (value) {
        thumb.style.left = `${value.origin.x + value.x * 60}px`;
        thumb.style.top = `${value.origin.y + value.y * 60}px`;
      }
    }
  },
  onButton(source, key, down) { smashInput.button(source, key, down); if (down) haptic('light'); },
  onVisual(value) {
    $$('[data-action]', smashSurface).forEach(b => b.classList.toggle('pressed', value.buttons.includes(b.dataset.action)));
  },
});
controlResets.push(() => { smashRouter.clear(); smashInput.clear(); });
function renderSmashSurface() {
  smashRouter.clear();
  const layout = smashLayout(smashSurface.clientWidth, smashSurface.clientHeight);
  smashRouter.layout(layout);
  smashSurface.replaceChildren();
  const hint = document.createElement('div');
  hint.className = 'smash-hint';
  hint.textContent = 'MOVIMIENTO\nApoya el dedo y desliza';
  smashSurface.append(hint);
  for (const b of layout.buttons) {
    const el = document.createElement('div');
    el.className = 'smash-action';
    el.dataset.action = b.id;
    el.textContent = b.label;
    Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.width}px`, height: `${b.height}px`, borderRadius: b.circle ? '50%' : '12px' });
    if (GAME_ACTIONS.smash[b.id]) el.style.fontSize = `${Math.max(12, Math.min(20, b.width / 6, b.height / 3))}px`;
    smashSurface.append(el);
  }
  const thumb = document.createElement('div');
  thumb.className = 'smash-thumb';
  thumb.hidden = true;
  smashSurface.append(thumb);
}
smashSurface.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (state.wsStatus !== 'open' || settingsOpen()) return;
  smashSurface.setPointerCapture(e.pointerId);
  const rect = smashSurface.getBoundingClientRect();
  smashRouter.start(e.pointerId, e.clientX - rect.left, e.clientY - rect.top);
});
smashSurface.addEventListener('pointermove', e => {
  const rect = smashSurface.getBoundingClientRect();
  smashRouter.move(e.pointerId, e.clientX - rect.left, e.clientY - rect.top);
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  smashSurface.addEventListener(event, e => smashRouter.end(e.pointerId));
}
window.addEventListener('resize', () => { if (!smashSurface.hidden) renderSmashSurface(); });
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => { if (!smashSurface.hidden) renderSmashSurface(); }).observe(smashSurface);
}
const gameSelect = $('#game-select');
gameSelect.value = settings.game;
gameSelect.addEventListener('change', () => { settings.game = gameSelect.value; saveSettings(); });

let statusTimer = null;

function updateCardNames() {
  for (const n of PLAYER_IDS) {
    $(`[data-card-name="${n}"]`).textContent = settings.names[n];
  }
}

function updateCards(data) {
  for (const n of PLAYER_IDS) {
    const dot = $(`[data-card-dot="${n}"]`);
    const txt = $(`[data-card-status="${n}"]`);
    const p = data && data.players && data.players[n];
    if (!p) {
      dot.className = "dot";
      txt.textContent = data === null ? "Servidor no responde" : "…";
      continue;
    }
    if (p.connected) {
      dot.className = "dot busy";
      txt.textContent = p.name ? `Ocupado · ${p.name}` : "Ocupado";
    } else {
      dot.className = "dot free";
      txt.textContent = "Libre";
    }
  }
}

async function pollStatus() {
  try {
    const res = await fetch("/status", { cache: "no-store" });
    if (!res.ok) throw new Error("status " + res.status);
    updateCards(await res.json());
  } catch {
    updateCards(null);
  }
}

function startStatusPoll() {
  stopStatusPoll();
  pollStatus();
  statusTimer = setInterval(pollStatus, 3000);
}
function stopStatusPoll() {
  clearInterval(statusTimer);
  statusTimer = null;
}

// Toast del picker (aviso temporal — p. ej. «Otro mando tomó tu slot»)
let pickerToastTimer = null;
function showPickerToast(msg, ms = 4000) {
  elPickerToast.textContent = msg;
  elPickerToast.classList.add("show");
  clearTimeout(pickerToastTimer);
  pickerToastTimer = setTimeout(() => elPickerToast.classList.remove("show"), ms);
}

function markLastCard() {
  $$(".card", elPicker).forEach((card) => {
    card.classList.toggle("last", Number(card.dataset.player) === settings.player);
  });
}

// ─── Navegación de pantallas ────────────────────────────────────────────────
function showPicker() {
  resetLocalControls();
  wsClose();
  stopMotion();
  releaseAllTriggers();
  releaseWakeLock();
  state.player = null;
  elPad.hidden = true;
  syncMotionListener();
  elPicker.hidden = false;
  elPad.removeAttribute("data-player");
  updateCardNames();
  markLastCard();
  startStatusPoll();
  checkRotateHint();
}

function showPad(player) {
  state.player = player;
  settings.player = player;
  saveSettings();
  stopStatusPoll();

  elPicker.hidden = true;
  elPad.hidden = false;
  elPad.dataset.game = settings.game;
  $('#smash-surface').hidden = settings.game !== 'smash';
  $('#btn-motion').hidden = settings.game === 'smash';
  if (settings.game === 'smash') requestAnimationFrame(renderSmashSurface);
  startControllerSensors();
  elPad.dataset.player = String(player);

  elPillName.textContent = settings.names[player];
  $$(".led", elPad).forEach((led) => {
    const on = Number(led.dataset.led) === player;
    led.classList.toggle("on", on);
    led.classList.toggle("blink", on); // parpadea hasta conectar
  });

  applyFaceLayout();
  updateLatency();
  updateBanner();
  checkRotateHint();
  requestAnimationFrame(cacheTriggerRects);

  shouldReconnect = true;
  setWsStatus("connecting");
  wsConnect();
  requestWakeLock();
}

$$(".card", elPicker).forEach((card) => {
  card.addEventListener("click", () => {
    if ($('[data-card-dot]', card).classList.contains('busy')) {
      if (eden) return showPickerToast("Jugador ocupado. Elige otro.");
      if (!window.confirm('Jugador ocupado. ¿Reemplazar su mando?')) return;
    }
    haptic("medium");
    showPad(Number(card.dataset.player));
  });
});

$("#btn-back").addEventListener("click", () => {
  haptic("light");
  showPicker();
});

// ─── Settings (modal) ───────────────────────────────────────────────────────
const sliders = {};

function createSlider(rootId, { min, max, value, decimals = 2, onInput, onChange }) {
  const root = $(rootId);
  const track = $(".slider-track", root);
  const fill = $(".slider-fill", root);
  const thumbEl = $(".slider-thumb", root);
  let pid = null;
  let rect = null;
  let val = value;

  const render = () => {
    const p = clamp((val - min) / (max - min), 0, 1);
    fill.style.width = `${p * 100}%`;
    thumbEl.style.left = `${p * 100}%`;
  };

  const valueFromX = (x) => {
    const p = clamp((x - rect.left) / rect.width, 0, 1);
    return min + p * (max - min);
  };

  root.addEventListener("pointerdown", (e) => {
    if (pid !== null) return;
    e.preventDefault();
    pid = e.pointerId;
    try { root.setPointerCapture(pid); } catch { /* no-op */ }
    rect = track.getBoundingClientRect();
    val = onInput(valueFromX(e.clientX));
    render();
  });
  root.addEventListener("pointermove", (e) => {
    if (e.pointerId !== pid) return;
    e.preventDefault();
    val = onInput(valueFromX(e.clientX));
    render();
  });
  const end = (e) => {
    if (e.pointerId !== pid) return;
    pid = null;
    onChange(val);
  };
  root.addEventListener("pointerup", end);
  root.addEventListener("pointercancel", end);

  render();
  return {
    set(v) { val = clamp(v, min, max); render(); },
    get() { return val; },
  };
}

const round2 = (v) => Math.round(v * 100) / 100;
const elEngageValue = $("#engage-value");
const elReleaseValue = $("#release-value");

function syncSliderLabels() {
  elEngageValue.textContent = settings.engage.toFixed(2);
  elReleaseValue.textContent = settings.release.toFixed(2);
}

function buildSliders() {
  sliders.engage = createSlider("#slider-engage", {
    min: 0.3,
    max: 0.9,
    value: settings.engage,
    onInput: (v) => {
      settings.engage = round2(clamp(v, 0.3, 0.9));
      // liberación SIEMPRE por debajo de la activación
      if (settings.release > settings.engage - 0.05) {
        settings.release = round2(settings.engage - 0.05);
        sliders.release.set(settings.release);
      }
      syncSliderLabels();
      return settings.engage;
    },
    onChange: () => { saveSettings(); sendConfig(); haptic("light"); },
  });

  sliders.release = createSlider("#slider-release", {
    min: 0.1,
    max: 0.85,
    value: settings.release,
    onInput: (v) => {
      settings.release = round2(clamp(v, 0.1, settings.engage - 0.05));
      syncSliderLabels();
      return settings.release;
    },
    onChange: () => { saveSettings(); sendConfig(); haptic("light"); },
  });
  syncSliderLabels();
}

function buildThemeGrid() {
  const grid = $("#theme-grid");
  grid.textContent = "";
  for (const [id, t] of Object.entries(THEMES)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-swatch" + (id === settings.theme ? " selected" : "");
    btn.dataset.theme = id;

    const pair = document.createElement("span");
    pair.className = "swatch-pair";
    const half1 = document.createElement("span");
    half1.className = "swatch-half sl";
    half1.style.background = `linear-gradient(135deg, ${t.L[0]}, ${t.L[1]} 55%, ${t.L[2]})`;
    const half2 = document.createElement("span");
    half2.className = "swatch-half sr";
    half2.style.background = `linear-gradient(225deg, ${t.R[0]}, ${t.R[1]} 55%, ${t.R[2]})`;
    pair.append(half1, half2);

    const label = document.createElement("span");
    label.className = "swatch-label";
    label.textContent = t.label;

    btn.append(pair, label);
    btn.addEventListener("click", () => {
      settings.theme = id;
      applyTheme(id);
      saveSettings();
      sendConfig();
      haptic("light");
      $$(".theme-swatch", grid).forEach((b) => b.classList.toggle("selected", b === btn));
    });
    grid.appendChild(btn);
  }
}

function bindNames() {
  for (const n of PLAYER_IDS) {
    const input = $(`#name-${n}`);
    input.value = settings.names[n];
    input.addEventListener("input", () => {
      settings.names[n] = input.value.slice(0, 14);
      if (state.player === n) {
        elPillName.textContent = settings.names[n] || `Jugador ${n}`;
      }
      updateCardNames();
    });
    input.addEventListener("change", () => {
      if (!settings.names[n].trim()) {
        settings.names[n] = `Jugador ${n}`;
        input.value = settings.names[n];
      }
      if (state.player === n) elPillName.textContent = settings.names[n];
      updateCardNames();
      saveSettings();
      sendConfig();
    });
  }
}

function bindSwap() {
  const driftToggle = $("#drift-toggle");
  const renderDrift = () => {
    driftToggle.classList.toggle("on", settings.tiltDrift);
    driftToggle.setAttribute("aria-checked", String(settings.tiltDrift));
  };
  renderDrift();
  driftToggle.addEventListener("click", async () => {
    settings.tiltDrift = !settings.tiltDrift;
    clearTiltDrift();
    saveSettings();
    renderDrift();
    if (settings.tiltDrift) await startControllerSensors();
    syncMotionListener();
  });
  const shakeToggle = $("#shake-toggle");
  const renderShake = () => {
    shakeToggle.classList.toggle("on", settings.shakeItem);
    shakeToggle.setAttribute("aria-checked", String(settings.shakeItem));
  };
  renderShake();
  shakeToggle.addEventListener("click", async () => {
    settings.shakeItem = !settings.shakeItem;
    releaseShakeItem();
    shakeDetector.reset();
    saveSettings();
    renderShake();
    if (settings.shakeItem) await startControllerSensors();
    syncMotionListener();
  });
  const toggle = $("#swap-toggle");
  const render = () => {
    toggle.classList.toggle("on", settings.swapAB);
    toggle.setAttribute("aria-checked", settings.swapAB ? "true" : "false");
  };
  render();
  toggle.addEventListener("click", () => {
    settings.swapAB = !settings.swapAB;
    render();
    applyFaceLayout();
    saveSettings();
    haptic("medium");
  });
}

function bindHapticSeg() {
  const seg = $("#haptic-seg");
  const render = () => {
    $$(".seg-btn", seg).forEach((b) =>
      b.classList.toggle("selected", b.dataset.haptic === settings.haptics));
  };
  render();
  $$(".seg-btn", seg).forEach((btn) => {
    btn.addEventListener("click", () => {
      settings.haptics = btn.dataset.haptic;
      setHapticMode(settings.haptics);
      saveSettings();
      render();
      haptic("medium"); // preview del nivel elegido
    });
  });
}

// Fila de debug del giro (ax/ay/az en vivo para calibración física)
let motionDebugTimer = null;
function startMotionDebug() {
  stopMotionDebug();
  const ax = $("#dbg-ax"), ay = $("#dbg-ay"), az = $("#dbg-az");
  const tick = () => {
    const fmt = (v) => (v == null ? "—" : v.toFixed(2));
    ax.textContent = fmt(motionDebug.ax);
    ay.textContent = fmt(motionDebug.ay);
    az.textContent = fmt(motionDebug.az);
  };
  tick();
  motionDebugTimer = setInterval(tick, 150);
}
function stopMotionDebug() {
  clearInterval(motionDebugTimer);
  motionDebugTimer = null;
}

function openSettings() {
  resetLocalControls();
  haptic("light");
  elSettings.hidden = false;
  startMotionDebug();
}
function closeSettings() {
  elSettings.hidden = true;
  stopMotionDebug();
  requestAnimationFrame(cacheTriggerRects);
}

$("#btn-settings").addEventListener("click", openSettings);
$("#picker-settings").addEventListener("click", openSettings);
$("#settings-close").addEventListener("click", () => { haptic("light"); closeSettings(); });
$("#settings-backdrop").addEventListener("click", closeSettings);

// ─── Prevención de gestos iOS ───────────────────────────────────────────────
document.addEventListener("gesturestart", (e) => e.preventDefault());
document.addEventListener("touchmove", (e) => {
  // permitir scroll y escritura dentro del panel de ajustes
  if (e.target && e.target.closest && e.target.closest(".sheet")) return;
  e.preventDefault();
}, { passive: false });
document.addEventListener("contextmenu", (e) => e.preventDefault());
// doble-tap zoom defensivo (algunos iOS lo disparan igual)
let lastTouchEnd = 0;
document.addEventListener("touchend", (e) => {
  const now = Date.now();
  if (now - lastTouchEnd < 320 && !(e.target && e.target.closest && e.target.closest(".sheet"))) {
    e.preventDefault();
  }
  lastTouchEnd = now;
}, { passive: false });

// ─── Init ───────────────────────────────────────────────────────────────────
// Standalone = lanzada desde el icono de pantalla de inicio (sin barra de
// Safari). En una pestaña normal la barra NO se puede ocultar por código en
// iPhone — lo único que funciona es guiar a "Agregar a pantalla de inicio".
const isStandalone =
  navigator.standalone === true ||
  matchMedia("(display-mode: standalone)").matches ||
  matchMedia("(display-mode: fullscreen)").matches;

function setupFullscreenCoach() {
  const hint = document.querySelector(".picker-hint");
  if (!hint) return;
  if (isStandalone) {
    hint.hidden = true; // ya está a pantalla completa: la guía sobra
    return;
  }
  hint.classList.add("coach");
  hint.innerHTML =
    "📱 La barra de Safari solo desaparece instalando el mando: " +
    "toca <b>Compartir</b> (▢↑) → <b>«Agregar a pantalla de inicio»</b> " +
    "y ábrelo desde el icono.";
}

function init() {
  applyTheme(settings.theme);
  initHaptics(settings.haptics);
  setupFullscreenCoach();

  // pad
  createStick($("#stick-l"), "L");
  createStick($("#stick-r"), "R");
  createDpad($("#dpad"));
  $$(".face-btn", elPad).forEach((el) => bindPressButton(el, { level: "medium" }));
  $$(".sym-btn", elPad).forEach((el) => bindPressButton(el, { level: "light" }));
  applyFaceLayout();

  // settings
  buildThemeGrid();
  buildSliders();
  bindNames();
  bindSwap();
  bindHapticSeg();

  state.orientation = computeOrientation();
  updateCardNames();
  markLastCard();

  // arranque: directo al último slot usado, o al picker
  // Always show game + occupancy before connecting; never silently take over.
  showPicker();
}

init();
