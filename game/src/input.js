// Keyboard input, normalised into game actions. Arrow keys and WASD both
// drive; Space is the drift key, Shift spends boost, Enter starts the race,
// R restarts, M mutes. Game keys never scroll the page.
export function createInput() {
  return {
    keys: new Set(),
    pressed: new Set(),
    up: false,
    down: false,
    left: false,
    right: false,
    drift: false,
    boost: false,
  };
}

const GAME_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ',
  'w', 'a', 's', 'd', 'W', 'A', 'S', 'D',
]);

export function attachInput(input, onAction) {
  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.key)) e.preventDefault();
    if (!e.repeat) {
      input.pressed.add(e.key);
      if (onAction) onAction(e.key);
    }
    input.keys.add(e.key);
    sync(input);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key);
    sync(input);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
    sync(input);
  });
}

function sync(input) {
  const k = input.keys;
  input.up = k.has('ArrowUp') || k.has('w') || k.has('W');
  input.down = k.has('ArrowDown') || k.has('s') || k.has('S');
  input.left = k.has('ArrowLeft') || k.has('a') || k.has('A');
  input.right = k.has('ArrowRight') || k.has('d') || k.has('D');
  input.drift = k.has(' ');
  input.boost = k.has('Shift');
}

// True once for the frame the key went down; call after the game reads it.
export function wasPressed(input, key) {
  return input.pressed.has(key);
}

export function clearPressed(input) {
  input.pressed.clear();
}

// The driving input for one fixed step.
export function driveInput(input) {
  return {
    throttle: input.up,
    brake: input.down,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
    drift: input.drift,
    boost: input.boost,
  };
}
