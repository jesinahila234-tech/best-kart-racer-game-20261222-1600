// Keyboard and mouse input. `keys` holds currently-held actions; one-shot
// actions (item, pause, mute...) are queued as events the main loop drains,
// so a tap between frames is never lost.

const KEY_MAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift', ShiftLeft: 'drift', ShiftRight: 'drift',
  KeyE: 'item', Enter: 'item',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
  KeyR: 'respawn',
  KeyH: 'help',
};

export const input = {
  held: new Set(),
  events: [],
  mouseSteer: 0, // -1 / 0 / 1 while the pointer is held on a screen half
  throttleHeldFor: 0, // seconds the accelerator has been held (rocket start)

  isDown(action) {
    return this.held.has(action);
  },

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  },

  steerAxis() {
    let axis = 0;
    if (this.isDown('left')) axis -= 1;
    if (this.isDown('right')) axis += 1;
    if (axis === 0) axis = this.mouseSteer;
    return axis;
  },
};

export function installInput(canvas, onAnyGesture) {
  window.addEventListener('keydown', (event) => {
    const action = KEY_MAP[event.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'drift'].includes(action)) event.preventDefault();
    if (event.repeat) return;
    input.held.add(action);
    if (['item', 'pause', 'mute', 'respawn', 'help'].includes(action)) {
      input.events.push(action);
    }
    onAnyGesture();
  });

  window.addEventListener('keyup', (event) => {
    const action = KEY_MAP[event.code];
    if (action) input.held.delete(action);
  });

  window.addEventListener('blur', () => {
    input.held.clear();
    input.mouseSteer = 0;
  });

  // Mouse: a click uses the held item; holding on the left/right third of
  // the screen steers, which keeps the game playable one-handed.
  canvas.addEventListener('pointerdown', (event) => {
    onAnyGesture();
    const rect = canvas.getBoundingClientRect();
    const fx = (event.clientX - rect.left) / rect.width;
    if (fx < 0.33) input.mouseSteer = -1;
    else if (fx > 0.67) input.mouseSteer = 1;
    else input.events.push('item');
  });
  const releaseMouse = () => { input.mouseSteer = 0; };
  canvas.addEventListener('pointerup', releaseMouse);
  canvas.addEventListener('pointerleave', releaseMouse);
}
