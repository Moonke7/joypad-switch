// La gravedad sobre Z distingue pantalla plana de pantalla vertical,
// independientemente de cuál extremo del teléfono esté hacia arriba.
export function createFlatDriftDetector() {
  let active = false;
  let filtered = null;
  let last = null;
  let candidateSince = null;
  return {
    reset() {
      active = false;
      filtered = last = candidateSince = null;
    },
    update(now, includingGravity, linear) {
      if (!includingGravity?.every(Number.isFinite)) return active;
      const dt = last === null ? 0 : now - last;
      if (last === null || dt > 300) {
        active = false;
        filtered = candidateSince = null;
      }
      last = now;
      // Quita la traslación cuando el navegador proporciona ambos sensores.
      const gravity = linear?.every(Number.isFinite)
        ? includingGravity.map((v, i) => v - linear[i]) : includingGravity;
      const magnitude = Math.hypot(...gravity);
      if (magnitude < 7 || magnitude > 13) {
        candidateSince = null;
        return active;
      }
      const flatness = Math.abs(gravity[2]) / magnitude;
      filtered = filtered === null ? flatness
        : filtered + (1 - Math.exp(-dt / 100)) * (flatness - filtered);
      // Activa a menos de ~20° de la mesa, suelta al superar ~35°.
      const target = active ? filtered >= 0.82 : filtered >= 0.94;
      if (target === active) candidateSince = null;
      else {
        if (candidateSince === null) candidateSince = now;
        if (now - candidateSince >= 120) {
          active = target;
          candidateSince = null;
        }
      }
      return active;
    },
  };
}
