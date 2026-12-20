export const GAMES = [
  { id: 'kart', title: 'Mario Kart 8 Deluxe', short: 'Mario Kart', icon: 'car-sports', color: '#e84b54', description: 'Carreras, derrape y objetos', controls: 'kart' },
  { id: 'smash', title: 'Super Smash Bros. Ultimate', short: 'Super Smash', icon: 'karate', color: '#8a60d1', description: 'Combate: golpe, especial y salto', controls: 'smash' },
  { id: 'jamboree', title: 'Super Mario Party Jamboree', short: 'Mario Party', icon: 'dice-6', color: '#f3a536', description: 'Tablero y minijuegos con botones', controls: 'party' },
  { id: 'hello-kitty', title: 'Hello Kitty Party Land', short: 'Hello Kitty', icon: 'bow-tie', color: '#e47aa8', description: 'Explora, interactúa y juega minijuegos', controls: 'sanrio' },
  { id: 'sanrio', title: 'Sanrio Party Land', short: 'Sanrio', icon: 'flower', color: '#e47aa8', description: 'Edición japonesa · controles equivalentes', controls: 'sanrio' },
];

export const GAME_PROFILES = {
  kart: { mode: 'kart', title: 'Mario Kart', hasMotion: true },
  smash: { mode: 'smash', title: 'Smash', hasMotion: false },
  jamboree: { mode: 'party', title: 'Jamboree', hasMotion: false },
  'hello-kitty': { mode: 'sanrio', title: 'Hello Kitty', hasMotion: false },
  sanrio: { mode: 'sanrio', title: 'Sanrio', hasMotion: false },
};

// Monochrome MaterialCommunityIcons glyph names for the adapted layouts.
export const ACTIONS = {
  kart: { a: 'flag-checkered', b: 'car-brake-alert', x: 'eye', y: 'flag-checkered', l: 'gift', r: 'steering' },
  smash: { a: 'karate', b: 'flash', x: 'arrow-up-bold', l: 'handshake', zr: 'shield' },
  party: { a: 'dice-6', b: 'keyboard-return', x: 'compass', y: 'book-open-page-variant', l: 'camera-outline', r: 'camera' },
  sanrio: { a: 'chat', b: 'arrow-up-bold', x: 'gamepad-variant', y: 'map', l: 'camera-outline', r: 'camera' },
};

export const ACTION_HINTS = {
  kart: { a: 'Acelerar', b: 'Frenar', x: 'Mirar atrás', y: 'Acelerar', l: 'Objeto', r: 'Derrapar' },
  smash: { a: 'Golpe', b: 'Especial', x: 'Salto', l: 'Agarre', zr: 'Escudo' },
  party: { a: 'Elegir / lanzar dado', b: 'Volver / saltar', x: 'Panel de juego', y: 'Mapa / libro', l: 'Cambiar cámara', r: 'Cámara' },
  sanrio: { a: 'Interactuar / confirmar', b: 'Saltar / volver', x: 'Panel de juego', y: 'Mapa / stickers', l: 'Cambiar cámara', r: 'Cámara' },
};
