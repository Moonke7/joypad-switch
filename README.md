# 🎮 joypad-air — phone controllers for macOS emulators

This checkout is currently customized for **Astris** on macOS. Its main flow
uses the native **Expo Go** client: launch `Iniciar.command`, scan its QR code,
and the server sends controller input to Astris. It includes a library for Mario
Kart 8 Deluxe, Smash Ultimate, Jamboree, and Hello Kitty/Sanrio Party Land, with
up to four players and adapted or classic Switch layouts. See
[JUGAR.md](JUGAR.md) for the detailed play guide.

> Guía en español: [README.es.md](README.es.md)

## Current setup: Astris + Expo Go

Requirements: a Mac with Astris at `/Applications/Astris.app`, Node.js, Expo Go
on each phone, and all devices on the same Wi-Fi network. Guest networks that
isolate devices will not work.

1. Open `Iniciar.command` from the repository root and keep its Terminal window open.
2. Grant **Accessibility** to Terminal if macOS asks. Astris must have been
   opened once already so its preferences exist.
3. Scan the Terminal QR code with Expo Go on each phone. Choose a game, a
   distinct player slot (P1–P4), and an adapted or classic controller.
4. Launch the game from Astris. Press Ctrl+C in that Terminal to stop Expo and
   the server.

The launcher configures or checks Astris player profiles, starts the controller
server on port `3003`, and starts Expo/Metro on `8081`. It stores preference
backups and the QR image under `.runtime/`. Restart the launcher after code
changes; if Expo serves an old bundle, run `bash Iniciar.command --clear`.

## Retained Ryujinx adapter

The original **Ryujinx** adapter remains available, as do the web/PWA client and
DSU support for Dolphin/Cemu. These are alternatives and are not the flow started
by this checkout's `Iniciar.command`. Run `npm run ryujinx:setup` to configure
Ryujinx and `npm run ryujinx:check` to check its configuration. For the optional
Ryujinx motion build, see `tools/ryujinx-build/`.

## Repository map

- `Iniciar.command`: this checkout's main Astris + server + Expo launcher.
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

## Development

```bash
npm run test:controls
npm test
```

For Astris key mappings, see `server/mappings.js` and
`scripts/configure-astris.py`. Four-player compatibility still needs testing
with real phones and games. MIT licensed; the Ryujinx adapter is retained.
