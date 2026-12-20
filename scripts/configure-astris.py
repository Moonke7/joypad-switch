import copy, json, os, plistlib, subprocess, sys

path = sys.argv[1]
with open(path, "rb") as f:
    prefs = plistlib.load(f)
opts = json.loads(prefs["RyujinxOptions"])
players = opts.get("playerInputConfig", [])

def configure(player, buttons, left_stick, right_stick, stick_buttons):
    cfg = next((p for p in players if p.get("playerIndex") == player), None)
    if cfg is None:
        template = next((p for p in players if p.get("playerIndex") == "Player1"), None)
        if template is None:
            raise SystemExit("Astris no tiene perfil Player1 en RyujinxOptions")
        cfg = copy.deepcopy(template)
        cfg["playerIndex"] = player
        players.append(cfg)
    buttons = {key: buttons.get(key, "Unbound") for key in (
        "a", "b", "x", "y", "l", "r", "zl", "zr", "plus", "minus",
        "dpad_up", "dpad_down", "dpad_left", "dpad_right", "sl", "sr")}
    cfg["backend"] = "WindowKeyboard"
    cfg["controllerType"] = "JoyconPair"
    cfg["useNintendoLayout"] = False
    cfg["leftJoycon"]["buttonL"] = buttons["l"]
    cfg["leftJoycon"]["buttonZl"] = buttons["zl"]
    cfg["leftJoycon"]["buttonMinus"] = buttons["minus"]
    for d in ("Up", "Down", "Left", "Right"):
        cfg["leftJoycon"]["dpad" + d] = buttons["dpad_" + d.lower()]
    cfg["leftJoycon"]["buttonSl"] = buttons["sl"]
    cfg["leftJoycon"]["buttonSr"] = buttons["sr"]
    cfg["rightJoycon"]["buttonSl"] = buttons["sl"]
    cfg["rightJoycon"]["buttonSr"] = buttons["sr"]
    cfg["rightJoycon"]["buttonA"] = buttons["a"]
    cfg["rightJoycon"]["buttonB"] = buttons["b"]
    cfg["rightJoycon"]["buttonX"] = buttons["x"]
    cfg["rightJoycon"]["buttonY"] = buttons["y"]
    cfg["rightJoycon"]["buttonR"] = buttons["r"]
    cfg["rightJoycon"]["buttonZr"] = buttons["zr"]
    cfg["rightJoycon"]["buttonPlus"] = buttons["plus"]
    for key, value in zip(("stickUp", "stickDown", "stickLeft", "stickRight"), left_stick):
        cfg["leftJoyconStick"][key] = value
    for key, value in zip(("stickUp", "stickDown", "stickLeft", "stickRight"), right_stick):
        cfg["rightJoyconStick"][key] = value
    cfg["leftJoyconStick"]["stickButton"] = stick_buttons[0]
    cfg["rightJoyconStick"]["stickButton"] = stick_buttons[1]

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
mappings = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    'import { MAPPINGS } from "./server/mappings.js"; '
    'import { toRyujinxKey } from "./tools/hid-key-table.mjs"; '
    'console.log(JSON.stringify(MAPPINGS, (k, v) => typeof v === "string" ? toRyujinxKey(v) : v))',
], cwd=root))
for n, mapping in mappings.items():
    directions = ("up", "down", "left", "right")
    sticks = mapping["sticks"]
    configure("Player" + n, mapping["buttons"],
              tuple(sticks["L"].get(d, "Unbound") for d in directions),
              tuple(sticks["R"].get(d, "Unbound") for d in directions),
              tuple(mapping["buttons"].get(k, "Unbound") for k in ("lstick", "rstick")))

# Astris 1.0.32 also accepts DSU/CemuHook motion. Keep keyboard for buttons
# while receiving each phone's gyro on its own DSU slot.
for player, slot in (("Player" + str(n), n - 1) for n in range(1, 5)):
    cfg = next(p for p in players if p.get("playerIndex") == player)
    cfg["dsuServerHost"] = "127.0.0.1"
    cfg["dsuServerPort"] = 26760
    cfg["dsuSlot"] = slot
    cfg["enableMotion"] = False
    cfg["enableCemuHookMotion"] = False

# Docked mode cannot use a Handheld controller.
for cfg in players:
    if cfg.get("playerIndex") == "Handheld":
        cfg["backend"] = "Invalid"

# Astris decodes UserDefaults.Data, not a string. Use the preferences API
# through defaults so cfprefsd is updated as well as the plist on disk.
if "--dry-run" in sys.argv:
    print(json.dumps(opts))
    raise SystemExit(0)
if "--check" in sys.argv:
    original = json.loads(prefs["RyujinxOptions"])["playerInputConfig"]
    fields = ("backend", "controllerType", "useNintendoLayout", "enableMotion", "enableCemuHookMotion", "leftJoycon", "rightJoycon", "leftJoyconStick", "rightJoyconStick")
    for expected in (p for p in players if p.get("playerIndex") in {"Player1", "Player2", "Player3", "Player4"}):
        current = next((p for p in original if p["playerIndex"] == expected["playerIndex"]), {})
        if any(current.get(k) != expected.get(k) for k in fields):
            raise SystemExit("Cierra Astris con Cmd+Q y vuelve a abrir Iniciar.command para configurar los cuatro jugadores.")
    print("Astris ya tiene las asignaciones de los cuatro jugadores.")
    raise SystemExit(0)
encoded = json.dumps(opts, separators=(",", ":")).encode("utf-8")
domain = os.path.splitext(path)[0]
subprocess.run(["/usr/bin/defaults", "write", domain,
                "RyujinxOptions", "-data", encoded.hex()], check=True)
saved = plistlib.loads(subprocess.check_output(
    ["/usr/bin/defaults", "export", domain, "-"]))
if not isinstance(saved.get("RyujinxOptions"), bytes):
    raise SystemExit("Astris: no se guardó la configuración como datos binarios")
actual = json.loads(saved["RyujinxOptions"])
if actual["playerInputConfig"] != players:
    raise SystemExit("Astris: no se conservaron los perfiles; no abriré el juego")
print("Perfiles guardados: Players 1–4 activos, con teclas distintas.")
