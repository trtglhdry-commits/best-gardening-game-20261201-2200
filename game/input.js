// input.js — mouse and keyboard for Sunpatch Garden. Input is turned
// into game actions (plant, water, harvest, pull weed, pick a tool or a
// seed, end the day) so main.js never reads raw events itself. Pointer
// positions are converted into the garden's virtual coordinates.

export const TOOLS = {
  hand: { id: 'hand', name: 'Hand', hint: 'Click a ripe crop to harvest it, or a weed to pull it.' },
  water: { id: 'water', name: 'Watering Can', hint: 'Click a bed to water its soil to 100%.' },
  trowel: { id: 'trowel', name: 'Trowel', hint: 'Click an empty bed to plant the selected seed.' },
};

// Virtual garden size: render.js draws in this space and scales to the
// canvas, so pointer maths is stable at any window size.
export const VIEW_W = 780;
export const VIEW_H = 620;

export function createInput(canvas, handlers) {
  const state = {
    mouseX: VIEW_W / 2,
    mouseY: 120,
    mouseIn: false,
    down: false,
  };

  function toVirtual(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const ox = (rect.width - VIEW_W * scale) / 2;
    const oy = (rect.height - VIEW_H * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  }

  canvas.addEventListener('pointermove', (event) => {
    const p = toVirtual(event);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.mouseIn = true;
    handlers.onHover(p.x, p.y);
  });
  canvas.addEventListener('pointerleave', () => {
    state.mouseIn = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const p = toVirtual(event);
    state.mouseX = p.x;
    state.mouseY = p.y;
    state.down = true;
    handlers.onAction(p.x, p.y);
  });
  window.addEventListener('pointerup', () => {
    state.down = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'h') handlers.onTool('hand');
    else if (key === 'w') handlers.onTool('water');
    else if (key === 't') handlers.onTool('trowel');
    else if (key === ' ') { event.preventDefault(); handlers.onEndDay(); }
    else if (key === 'enter') handlers.onEndDay();
    else if (key === '1' || key === '2' || key === '3' || key === '4') handlers.onSeedKey(key);
    else if (key === 'escape') handlers.onEscape();
  });

  return state;
}
