export type InputAction = 'interact' | 'companion' | 'guide' | 'menu' | 'mute' | 'ask' | 'voice' | 'lens';

const ACTION_KEYS: Record<string, InputAction> = {
  KeyE: 'interact',
  Enter: 'interact',
  Space: 'interact',
  KeyQ: 'companion',
  KeyG: 'guide',
  Escape: 'menu',
  KeyP: 'menu',
  KeyM: 'mute',
  KeyT: 'ask',
  Slash: 'ask',
  KeyV: 'voice',
  KeyL: 'lens',
};

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/**
 * Keyboard and pointer input.
 *
 * Looking is click-and-drag (mouse or touch) rather than pointer lock: the cursor stays
 * free, nothing is captured, and people who have never played a 3D game are not disoriented.
 * Everything is also reachable from the keyboard alone: arrows walk and turn.
 */
export class Input {
  /** When false (menus, title), world input is ignored and held keys are released. */
  enabled = false;
  private keys = new Set<string>();
  private lookDX = 0;
  private lookDY = 0;
  private dragging = false;
  private dragMoved = 0;
  private lastX = 0;
  private lastY = 0;
  private actionHandlers: ((action: InputAction) => void)[] = [];
  private clickHandlers: ((x: number, y: number) => void)[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      this.dragging = true;
      this.dragMoved = 0;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dragMoved += Math.abs(dx) + Math.abs(dy);
      if (this.enabled) {
        this.lookDX += dx;
        this.lookDY += dy;
      }
    });
    const end = (e: PointerEvent): void => {
      if (!this.dragging) return;
      this.dragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (this.enabled && e.type === 'pointerup' && this.dragMoved < 6) {
        for (const h of this.clickHandlers) h(e.clientX, e.clientY);
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const action = ACTION_KEYS[e.code];

    // Words being typed (a request to Quinn) are words, not controls. Escape still gets out.
    const field = document.activeElement;
    const typing = (field instanceof HTMLInputElement && field.type === 'text') || field instanceof HTMLTextAreaElement;
    if (typing && e.code !== 'Escape') return;

    // The menu key always works, so the player can always pause or leave.
    if (action === 'menu') {
      if (!e.repeat) for (const h of this.actionHandlers) h('menu');
      e.preventDefault();
      return;
    }
    if (!this.enabled) return;

    // Keys pressed while a button or other control has focus belong to that control.
    const active = document.activeElement;
    const inWorld = !active || active === document.body || active === this.canvas;
    if (!inWorld) return;

    if (MOVE_KEYS.has(e.code)) {
      this.keys.add(e.code);
      e.preventDefault();
    } else if (action) {
      if (!e.repeat) for (const h of this.actionHandlers) h(action);
      e.preventDefault();
    }
  }

  onAction(handler: (action: InputAction) => void): void {
    this.actionHandlers.push(handler);
  }

  /** A click or tap on the world that was not a drag. */
  onClick(handler: (x: number, y: number) => void): void {
    this.clickHandlers.push(handler);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.lookDX = this.lookDY = 0;
    }
  }

  private down(code: string): number {
    return this.keys.has(code) ? 1 : 0;
  }

  /** Forward/back, strafe and keyboard turn, each -1..1. */
  axes(): { forward: number; strafe: number; turn: number } {
    if (!this.enabled) return { forward: 0, strafe: 0, turn: 0 };
    return {
      forward: Math.max(this.down('KeyW'), this.down('ArrowUp')) - Math.max(this.down('KeyS'), this.down('ArrowDown')),
      strafe: this.down('KeyD') - this.down('KeyA'),
      turn: this.down('ArrowRight') - this.down('ArrowLeft'),
    };
  }

  /** Pointer look movement since the last call, in pixels. */
  consumeLook(): { dx: number; dy: number } {
    const out = { dx: this.lookDX, dy: this.lookDY };
    this.lookDX = this.lookDY = 0;
    return out;
  }
}
