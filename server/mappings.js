// Nombres de teclas según el enum Key de @nut-tree-fork/nut-js.
// Cada jugador usa un set sin colisiones para que Astris pueda distinguirlos.
//
// Si quieres remapear, edita estos valores y reinicia el servidor.
// Después en Astris -> Input -> Player N -> Keyboard, asigna las
// mismas teclas a cada botón.

export const MAPPINGS = {
  1: {
    buttons: {
      a: "Z", b: "X", x: "C", y: "V",
      // Coincide con el perfil WindowKeyboard predeterminado de Astris.
      l: "E", r: "U",
      zl: "Q", zr: "O",
      plus: "Equal", minus: "Minus",
      lstick: "F", rstick: "H",
      home: "Num7", capture: "Num8",
      dpad_up: "Up", dpad_down: "Down", dpad_left: "Left", dpad_right: "Right",
      sl: "R", sr: "P",
    },
    sticks: {
      L: { up: "W", down: "S", left: "A", right: "D" },
      R: { up: "I", down: "K", left: "J", right: "L" },
    },
  },
  2: {
    // Teclas reales asignadas en Ryujinx para el Jugador 2 (verificado
    // mapeando la ventana de Entrada). Solo letras/números/coma/= y flechas,
    // que se asignan sin problemas en un MacBook (sin teclado numérico).
    buttons: {
      a: "M", b: "N", x: "Y", y: "T",
      l: "B", r: "G",
      zl: "Num9", zr: "Num0",
      plus: "Comma", minus: "Period",
      // Estas teclas F quedan separadas del mapeo de Player 1.
      lstick: "F9", rstick: "F10",
      home: "F11", capture: "F12",
      dpad_up: "F1", dpad_down: "F2", dpad_left: "F3", dpad_right: "F4",
      // Use printable keys Astris can bind; F13/F14 aren't bindable there.
      sl: "Semicolon", sr: "Quote",
    },
    sticks: {
      // Las flechas pertenecen a la cruceta de Player 1.
      L: { up: "Num1", down: "Num2", left: "Num3", right: "Num4" },
      // Stick derecho sin uso en Mario → teclas F sin asignar en Ryujinx.
      R: { up: "F5", down: "F6", left: "F7", right: "F8" },
    },
  },
  3: {
    buttons: {
      a: "Num5", b: "Num6", x: "LeftBracket", y: "RightBracket",
      l: "Backslash", r: "Slash", zl: "Grave", zr: "Tab",
      plus: "Return", minus: "Backspace",
      dpad_up: "Insert", dpad_down: "Delete", dpad_left: "CapsLock", dpad_right: "Clear",
    },
    sticks: {
      L: { up: "Home", down: "End", left: "PageUp", right: "PageDown" },
      R: { up: "F13", down: "F14", left: "F15", right: "F16" },
    },
  },
  4: {
    buttons: {
      a: "NumPad1", b: "NumPad2", x: "NumPad3", y: "NumPad4",
      l: "NumPad5", r: "NumPad6", zl: "NumPad7", zr: "NumPad8",
      plus: "NumPad9", minus: "NumPad0",
      dpad_up: "LeftShift", dpad_down: "RightShift", dpad_left: "LeftControl", dpad_right: "RightControl",
    },
    sticks: {
      L: { up: "Divide", down: "Multiply", left: "Subtract", right: "Add" },
      R: { up: "F17", down: "F18", left: "F19", right: "F20" },
    },
  },
};

export const PLAYER_IDS = Object.keys(MAPPINGS).map(Number);
