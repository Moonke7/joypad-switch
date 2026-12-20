# Repository guidance

- Treat `Iniciar.command` and `JUGAR.md` as the source of truth for the current
  local play flow (Astris + Expo Go). Keep the README claims aligned with the
  actual launcher and implementation; describe Ryujinx as a retained alternative
  unless the default flow changes.
- Whenever a change affects app behavior, controls, setup steps, commands,
  requirements, ports, or repository structure, update the relevant user-facing
  docs in the same task: `README.es.md`, `README.md`, and/or `JUGAR.md`. Keep the
  English and Spanish READMEs equivalent in scope and maintain their repository
  maps when folders or responsibilities change.
- `juegos/`, `.runtime/`, `.cache/`, and dependency folders are local/user data;
  do not add their contents to Git or remove them without explicit instruction.
- Preserve the Ryujinx adapter unless explicitly asked to remove it.
