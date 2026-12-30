export interface InputCallbacks {
  onShiftUp(): void;
  onShiftDown(): void;
  onToggleAuto(): void;
  onCameraMode(): void;
  onCameraDist(): void;
  onReset(): void;
  onHelp(): void;
  onMenu(): void;
  onTimeNext(): void;
  onWeatherNext(): void;
}

export interface DriveInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
}

const GAME_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyR',
  'KeyV',
  'KeyC',
  'KeyM',
  'KeyH',
  'KeyT',
  'KeyY',
  'Space',
  'Escape',
]);

export class InputManager {
  private keys = new Set<string>();
  private cb: InputCallbacks;
  private prevPad: Record<number, boolean> = {};

  constructor(cb: InputCallbacks) {
    this.cb = cb;
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private isTyping(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape' && this.isTyping(e)) {
      (e.target as HTMLElement).blur();
      return;
    }
    if (!GAME_KEYS.has(e.code)) return;
    if (this.isTyping(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    switch (e.code) {
      case 'KeyE':
        this.cb.onShiftUp();
        break;
      case 'KeyQ':
        this.cb.onShiftDown();
        break;
      case 'KeyM':
        this.cb.onToggleAuto();
        break;
      case 'KeyV':
        this.cb.onCameraMode();
        break;
      case 'KeyC':
        this.cb.onCameraDist();
        break;
      case 'KeyR':
        this.cb.onReset();
        break;
      case 'KeyH':
        this.cb.onHelp();
        break;
      case 'KeyT':
        this.cb.onTimeNext();
        break;
      case 'KeyY':
        this.cb.onWeatherNext();
        break;
      case 'Escape':
        this.cb.onMenu();
        break;
      default:
        break;
    }
  }

  /** Klavye + kontrolcü girişini birleştirir. Direksiyon ham hedeftir; yumuşatma fizikte yapılır. */
  sample(): DriveInput {
    let throttle = this.keys.has('KeyW') ? 1 : 0;
    let brake = this.keys.has('KeyS') ? 1 : 0;
    let steer = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let handbrake = this.keys.has('Space');

    let pad: Gamepad | undefined;
    try {
      pad = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).find(
        (p): p is Gamepad => !!p && p.connected,
      );
    } catch {
      pad = undefined;
    }

    if (pad) {
      const ax = pad.axes[0] ?? 0;
      const dead = Math.abs(ax) < 0.12 ? 0 : (ax - Math.sign(ax) * 0.12) / 0.88;
      if (Math.abs(dead) > Math.abs(steer)) steer = dead;
      const rt = pad.buttons[7]?.value ?? 0;
      const lt = pad.buttons[6]?.value ?? 0;
      throttle = Math.max(throttle, rt);
      brake = Math.max(brake, lt);
      if (pad.buttons[0]?.pressed) handbrake = true;

      this.edge(pad, 5, () => this.cb.onShiftUp());
      this.edge(pad, 4, () => this.cb.onShiftDown());
      this.edge(pad, 3, () => this.cb.onToggleAuto());
      this.edge(pad, 2, () => this.cb.onCameraMode());
      this.edge(pad, 1, () => this.cb.onCameraDist());
      this.edge(pad, 8, () => this.cb.onReset());
      this.edge(pad, 9, () => this.cb.onMenu());
    }

    return {
      throttle,
      brake,
      steer: Math.max(-1, Math.min(1, steer)),
      handbrake,
    };
  }

  private edge(pad: Gamepad, index: number, fn: () => void): void {
    const pressed = !!pad.buttons[index]?.pressed;
    if (pressed && !this.prevPad[index]) fn();
    this.prevPad[index] = pressed;
  }
}
