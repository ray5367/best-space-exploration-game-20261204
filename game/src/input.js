// Keyboard and mouse input, kept in one place so the game logic never
// touches DOM events directly. Keys are tracked by code; the mouse reports
// canvas pixels, which main.js converts to world coordinates.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, clicked: false, down: false };
  const pressed = new Set(); // keys pressed since last consume (edge trigger)

  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    KeyE: 'interact', Space: 'brake',
    Enter: 'confirm', KeyP: 'pause', KeyM: 'mute', KeyR: 'restart',
    Digit1: 'buy1', Digit2: 'buy2', Digit3: 'buy3',
    Escape: 'escape',
  };

  function onKeyDown(e) {
    const name = keyMap[e.code];
    if (!name) return;
    if (['up', 'down', 'left', 'right', 'Space'].includes(name)) e.preventDefault();
    if (!keys.has(name)) pressed.add(name);
    keys.add(name);
  }
  function onKeyUp(e) {
    const name = keyMap[e.code];
    if (name) keys.delete(name);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }
  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    mouse.clicked = true;
  }
  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    keys,
    mouse,
    isDown(name) { return keys.has(name); },
    // Edge trigger: true once per physical press.
    wasPressed(name) {
      if (pressed.has(name)) { pressed.delete(name); return true; }
      return false;
    },
    consumeClick() {
      const c = mouse.clicked;
      mouse.clicked = false;
      return c;
    },
  };
}
