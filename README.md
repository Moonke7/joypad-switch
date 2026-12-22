# Joypad for Eden

[Español](README.es.md) · [Release checks in Spanish](PRUEBAS.md) · [Astris guide](JUGAR.md)

Use up to four phones as Nintendo Switch controllers in Eden. The browser sends input to the PC over WebSocket. The local server forwards it to Eden via DSU. Each player gets the classic layout with two analog sticks, a D-pad, buttons and triggers.

| Platform | Status |
|---|---|
| CachyOS Linux and Eden 0.2.1 | Connection and controls tested with Android and iOS |
| Windows | Preliminary support. Gameplay on native Windows is pending |
| Four players and motion | Four slots implemented. Simultaneous testing with four phones and sensors is pending |

## Quick start

Install [Node.js 24 with npm](https://nodejs.org/) and Eden. Open Eden once to create its settings and close it. Extract the project ZIP or clone the repository. Connect your PC and phones to the same private network. Ethernet works for the PC.

**First launch updates Eden’s global P1–P4 controls** and saves a backup. The launcher runs `npm ci --omit=optional` if dependencies are missing. Downloading packages needs internet access. The phone only needs a browser.

### Windows

1. Double-click `start.bat` in the project folder or run `.\start.bat` from PowerShell.
2. If Windows asks for network access for Node.js, allow only your trusted private network.
3. If Node.js is missing from PATH, reopen the terminal after installation. You can use `npm.cmd` for npm commands in PowerShell.

### Linux

Run `./start.sh` from the project folder. If the ZIP lost executable permissions, use `sh start.sh`.

### Connect and play

1. Wait for the P1–P4 assignment message and launch Eden. Keep the terminal open.
2. Scan the QR for your PC’s LAN address. Prefer Wi-Fi or Ethernet if several appear. You can also enter the URL in Chrome or Safari.
3. Rotate the phone and choose an available slot. Eden maps P1–P4 to **UDP Controller 0–3** respectively. All four remain visible when phones disconnect.
4. Check A and both sticks in Eden’s controller settings. Press Ctrl+C in the terminal to stop.

The server listens on the PC’s IPv4 interfaces without a password. Use a trusted network. The web port starts at TCP 3001 and may change if busy. DSU listens only on `127.0.0.1:26760` on the PC. Do not forward router ports.

## Configuration and restore

Linux uses `~/.config/eden/qt-config.ini` and respects `XDG_CONFIG_HOME`. Windows checks `%APPDATA%\eden\config\qt-config.ini` and `%APPDATA%\eden\qt-config.ini`. If both exist or you use a portable installation, specify the exact file before starting. PowerShell example:

```powershell
$env:EDEN_CONFIG = 'D:\My games\Eden\user\config\qt-config.ini'
.\start.bat
```

The first change saves `qt-config.ini.joypad-backup` beside the file. Settings persist after shutdown. To restore the original controls and UDP server, close Eden and Joypad and run `npm run eden:restore` with the same path. Other current settings are preserved. Starting Joypad again will reapply UDP bindings.

To skip automatic configuration, run `EDEN_AUTO_CONFIG=0 ./start.sh` on Linux or set `$env:EDEN_AUTO_CONFIG = '0'` before launching the BAT in PowerShell. Enable **Enable UDP controllers** in Eden, add the local server and assign a Pro Controller for each player.

## Troubleshooting

| Symptom | What to check |
|---|---|
| QR does not open | Use the right interface URL. Check the firewall and avoid isolated guest networks. |
| IP no privada | Try the LAN QR instead of Tailscale. Only if you have identified the phone, add its exact IPv4 to `EDEN_PHONE_IPS`. Separate multiple phones with commas. |
| Keyboard appears | Close Eden and restart the server. Check the INI path and the assignment message. |
| UDP port busy | Close other DSU servers or set `DSU_PORT` before starting. |
| Lag or disconnects | Open `/status` at the QR address. Check `players`, `rttMs`, `heldButtons`, `axes` and `dsu.subscribers`. After 1.5 s without a response, controls return to neutral. After 5 s the connection closes and the browser retries. |
| Motion unavailable | Grant sensor permission and use trusted HTTPS for the PC’s IP. Set `TLS_KEY_FILE`, `TLS_CERT_FILE` and `TLS_CA_FILE` before starting. The last path must point only to the public CA certificate. |

## Development

`npm ci --omit=optional` installs the Eden server. `npm run eden` starts it. Run `npm run test:eden` for offline tests and `npm run test:eden:live` for the local HTTP, WebSocket and DSU test. The latter uses a temporary profile. GitHub Actions runs both on Windows and Linux when enabled.

## Other modes from the original project

The project retains Astris on macOS with Expo Go and five game profiles. Follow [JUGAR.md](JUGAR.md) and use `npm ci --include=optional` to install the native keyboard backend.

## Retained Ryujinx adapter

The original **Ryujinx** adapter remains available, as do the web/PWA client and
DSU support for Dolphin/Cemu. These are alternatives and are not the flow started
by this checkout's `Iniciar.command`. Run `npm run ryujinx:setup` to configure
Ryujinx and `npm run ryujinx:check` to check its configuration. For the optional
Ryujinx motion build, see `tools/ryujinx-build/`.

## Repository map

- `start.sh`, `start.bat` and `server/eden.js` start the Eden server and maintain four pads.
- `server/eden-config.js` and `tools/eden-restore.mjs` manage settings and backups.
- `.github/workflows/eden.yml` and `PRUEBAS.md` cover automated and manual tests.
- `Iniciar.command`: macOS Astris + server + Expo launcher.
- `JUGAR.md`: play instructions and controls for the five available games.
- `app/`: native Expo client that runs on phones.
- `server/`: Node server, client connections, mappings, and DSU protocol.
- `public/`: web/PWA controller and `/setup` dashboard.
- `scripts/`: Astris configuration and Expo QR helper scripts.
- `tools/`: adapters and utilities, including Ryujinx setup/build support.
- `tests/`: automated controller, profile, and server tests.
- `juegos/`: local game files; excluded from Git and should not be uploaded.
- `.runtime/` and `.cache/`: local runtime/cache data, excluded from Git.
- `install.sh`, `mandos.command`: legacy installer and launcher; not used by
  `Iniciar.command`.
- `README.md` / `README.es.md`: English and Spanish project guides.

## Credits and license

Based on [Moonke7/joypad-switch](https://github.com/Moonke7/joypad-switch) · [mindavidev/joypad-air](https://github.com/mindavidev/joypad-air) · [MIT](LICENSE)
