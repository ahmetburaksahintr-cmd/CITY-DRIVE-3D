export type WeatherId = 'clear' | 'partly' | 'fog' | 'rain' | 'afterrain';

export interface WeatherInfo {
  id: WeatherId;
  label: string;
  desc: string;
  /** Yol tutunma çarpanı (1 = kuru asfalt). */
  grip: number;
  /** Cesium sis yoğunluğu. */
  fog: number;
  /** Yağmur şiddeti 0..1 (ekran üstü yağmur efekti). */
  rain: number;
  /** Güneş ışığı çarpanı (0.55..1). */
  light: number;
  /** Sis / pus rengi. */
  haze: string;
  /** Gökyüzü maviliği kaydırması. */
  hue: number;
}

export const WEATHERS: WeatherInfo[] = [
  { id: 'clear', label: 'Açık', desc: 'Temiz hava, tam tutunma.', grip: 1, fog: 0.00018, rain: 0, light: 1, haze: '#bcd3ea', hue: 0 },
  { id: 'partly', label: 'Parçalı Bulutlu', desc: 'Hafif bulut, kuru yol.', grip: 1, fog: 0.0003, rain: 0, light: 0.9, haze: '#c3ccd6', hue: -0.02 },
  { id: 'fog', label: 'Sisli', desc: 'Görüş düşük, yol hafif nemli.', grip: 0.94, fog: 0.0022, rain: 0, light: 0.78, haze: '#c9ced3', hue: -0.04 },
  { id: 'rain', label: 'Yağmurlu', desc: 'Sağanak yağmur. Yol kaygan, dikkat!', grip: 0.72, fog: 0.0011, rain: 1, light: 0.62, haze: '#8f9aa6', hue: -0.06 },
  { id: 'afterrain', label: 'Yağmur Sonrası', desc: 'Yağmur dindi, asfalt hâlâ ıslak.', grip: 0.86, fog: 0.00045, rain: 0.12, light: 0.88, haze: '#a8bbc9', hue: -0.03 },
];

export function getWeather(id: string): WeatherInfo {
  return WEATHERS.find((w) => w.id === id) ?? WEATHERS[0];
}

/** Ekranın önüne yağan yağmur damlaları (hafif 2D canvas efekti). */
export class RainOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private drops: { x: number; y: number; len: number; speed: number; alpha: number }[] = [];
  private intensity = 0;
  private raf = 0;
  private w = 0;
  private h = 0;
  private last = 0;
  private running = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'rain';
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  private resize(): void {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.seed();
  }

  private seed(): void {
    const count = Math.round(240);
    this.drops = [];
    for (let i = 0; i < count; i++) this.drops.push(this.newDrop(true));
  }

  private newDrop(anywhere: boolean): { x: number; y: number; len: number; speed: number; alpha: number } {
    const speed = 620 + Math.random() * 520;
    return {
      x: Math.random() * (this.w + 160) - 80,
      y: anywhere ? Math.random() * this.h : -20 - Math.random() * 60,
      len: 10 + Math.random() * 18,
      speed,
      alpha: 0.16 + Math.random() * 0.3,
    };
  }

  /** Yağmur şiddeti. 0 = kapalı. */
  setIntensity(v: number): void {
    this.intensity = Math.max(0, Math.min(1, v));
    if (this.intensity > 0) this.start();
    else this.stop();
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.canvas.style.display = 'block';
    this.last = 0;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.canvas.style.display = 'none';
    this.ctx.clearRect(0, 0, this.w, this.h);
  }

  private tick(now: number): void {
    if (!this.running) return;
    this.raf = requestAnimationFrame((t) => this.tick(t));
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    const active = Math.round(this.drops.length * this.intensity);
    ctx.lineCap = 'round';
    for (let i = 0; i < active; i++) {
      const d = this.drops[i];
      d.y += d.speed * dt;
      d.x += d.speed * 0.22 * dt;
      if (d.y > this.h + 20) Object.assign(d, this.newDrop(false));
      ctx.strokeStyle = `rgba(200, 224, 255, ${d.alpha * (0.55 + this.intensity * 0.45)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.22, d.y - d.len);
      ctx.stroke();
    }
  }
}
