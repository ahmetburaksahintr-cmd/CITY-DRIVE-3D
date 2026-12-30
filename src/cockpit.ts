import type { CarSpec } from './cars';
import type { CarState } from './physics';

export interface CockpitTrip {
  /** Toplam yol (m). */
  dist: number;
  /** En yüksek hız (km/s). */
  top: number;
  /** Sürüş süresi (sn). */
  time: number;
}

export interface CockpitData {
  car: CarState;
  spec: CarSpec;
  /** Boya rengi (hex). */
  paint: string;
  place: string;
  timeLabel: string;
  /** Yerel saat (0-24). */
  hour: number;
  weatherLabel: string;
  weatherGrip: number;
  trip: CockpitTrip;
  /** Vites kulakçığı parlaması 0..1 (yukarı / aşağı). */
  paddleUp: number;
  paddleDown: number;
}

const FONT = '"Segoe UI", system-ui, -apple-system, Arial, sans-serif';
const COMPASS = ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'];

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((ch) => ch + ch).join('') : h;
  return [parseInt(full.slice(0, 2), 16) || 255, parseInt(full.slice(2, 4), 16) || 138, parseInt(full.slice(4, 6), 16) || 42];
}

function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

const rgba = (rgb: [number, number, number], a: number) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;

/**
 * Kokpit görünümü: direksiyon, F1 vites kulakçıkları, dijital gösterge ekranı,
 * haritalı orta ekran ve yolcu bilgi ekranı. 2D canvas ile çizilir; her bilgisayarda hızlı çalışır.
 */
export class Cockpit {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private visible = false;
  private tiles = new Map<string, HTMLImageElement>();
  private accent: [number, number, number] = [255, 138, 42];
  private accentSoft: [number, number, number] = [255, 190, 110];
  private gearText = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'cockpit';
    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.canvas.style.display = 'none';
    window.addEventListener('resize', () => this.resize());
  }

  setVisible(v: boolean): void {
    if (v === this.visible) return;
    this.visible = v;
    this.canvas.style.display = v ? 'block' : 'none';
    if (v) this.resize();
    else this.ctx.clearRect(0, 0, this.w, this.h);
  }

  private resize(): void {
    this.dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /* ------------------------------------------------------------ yardımcılar */

  private text(
    c: CanvasRenderingContext2D,
    s: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 600,
    align: CanvasTextAlign = 'left',
    baseline: CanvasTextBaseline = 'alphabetic',
  ): void {
    c.font = `${weight} ${size}px ${FONT}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = baseline;
    c.fillText(s, x, y);
  }

  private tileImg(z: number, x: number, y: number): HTMLImageElement {
    const key = `${z}/${x}/${y}`;
    let img = this.tiles.get(key);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
      this.tiles.set(key, img);
      if (this.tiles.size > 160) {
        const first = this.tiles.keys().next().value;
        if (first) this.tiles.delete(first);
      }
    }
    return img;
  }

  /* ---------------------------------------------------------------- çizim */

  draw(d: CockpitData): void {
    if (!this.visible) return;
    const c = this.ctx;
    const W = this.w;
    const H = this.h;
    if (!W || !H) return;
    if (this.canvas.width !== Math.round(W * this.dpr)) this.resize();

    const raw = hexRgb(d.paint);
    const lum = 0.299 * raw[0] + 0.587 * raw[1] + 0.114 * raw[2];
    this.accent = lum < 95 ? mix(raw, [210, 225, 240], 0.62) : raw;
    this.accentSoft = mix(this.accent, [255, 255, 255], 0.45);
    this.gearText = d.car.gear === -1 ? 'R' : d.car.gear === 0 ? 'N' : String(d.car.gear);

    c.clearRect(0, 0, W, H);
    this.drawCowlAndDash(c, W, H);
    this.drawPillars(c, W, H);
    this.drawCluster(c, W, H, d);
    this.drawWheel(c, W, H, d);
    this.drawCenterScreen(c, W, H, d);
    this.drawSideScreen(c, W, H, d);
    this.drawConsole(c, W, H, d);
    this.drawMirror(c, W, H);
  }

  /** Ön cam altı gölgesi ve torpido üst yüzeyi. */
  private drawCowlAndDash(c: CanvasRenderingContext2D, W: number, H: number): void {
    // Torpido üstünün cama yansıyan gölgesi
    const sh = c.createLinearGradient(0, H * 0.42, 0, H * 0.62);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.5)');
    c.fillStyle = sh;
    c.fillRect(0, H * 0.42, W, H * 0.22);

    // Torpido gövdesi (üst kenar yumuşak kavis)
    c.beginPath();
    c.moveTo(0, H * 0.665);
    c.bezierCurveTo(W * 0.22, H * 0.58, W * 0.78, H * 0.58, W, H * 0.665);
    c.lineTo(W, H);
    c.lineTo(0, H);
    c.closePath();
    const g = c.createLinearGradient(0, H * 0.6, 0, H);
    g.addColorStop(0, '#1a1f27');
    g.addColorStop(0.22, '#12161c');
    g.addColorStop(0.6, '#0a0d12');
    g.addColorStop(1, '#06080b');
    c.fillStyle = g;
    c.fill();

    // Üst kenar deri dikişi (boya renginde ambiyans)
    c.beginPath();
    c.moveTo(0, H * 0.678);
    c.bezierCurveTo(W * 0.22, H * 0.592, W * 0.78, H * 0.592, W, H * 0.678);
    c.strokeStyle = rgba(this.accent, 0.55);
    c.lineWidth = 2;
    c.setLineDash([7, 5]);
    c.shadowColor = rgba(this.accent, 0.9);
    c.shadowBlur = 12;
    c.stroke();
    c.setLineDash([]);
    c.shadowBlur = 0;

    // Cam havalandırma ızgarası (ince çizgiler)
    c.beginPath();
    c.moveTo(0, H * 0.69);
    c.bezierCurveTo(W * 0.22, H * 0.604, W * 0.78, H * 0.604, W, H * 0.69);
    c.strokeStyle = 'rgba(255,255,255,0.06)';
    c.lineWidth = 1;
    c.stroke();

    // Yan havalandırma menfezleri
    this.drawVent(c, W * 0.048, H * 0.735, H);
    this.drawVent(c, W * 0.972, H * 0.735, H);
  }

  private drawVent(c: CanvasRenderingContext2D, x: number, y: number, H: number): void {
    const r = H * 0.045;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = '#0b0e13';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 2;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(x - r * 0.62, y + i * r * 0.3);
      c.lineTo(x + r * 0.62, y + i * r * 0.3);
      c.stroke();
    }
    c.beginPath();
    c.arc(x, y, r * 0.28, 0, Math.PI * 2);
    c.fillStyle = rgba(this.accent, 0.25);
    c.fill();
  }

  /** Sol/sağ A sütunları. */
  private drawPillars(c: CanvasRenderingContext2D, W: number, H: number): void {
    const g1 = c.createLinearGradient(0, 0, W * 0.045, 0);
    g1.addColorStop(0, '#0c0f14');
    g1.addColorStop(1, 'rgba(12,15,20,0)');
    c.fillStyle = g1;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(W * 0.02, 0);
    c.lineTo(W * 0.055, H * 0.66);
    c.lineTo(0, H * 0.66);
    c.closePath();
    c.fill();

    const g2 = c.createLinearGradient(W, 0, W * 0.955, 0);
    g2.addColorStop(0, '#0c0f14');
    g2.addColorStop(1, 'rgba(12,15,20,0)');
    c.fillStyle = g2;
    c.beginPath();
    c.moveTo(W, 0);
    c.lineTo(W * 0.98, 0);
    c.lineTo(W * 0.945, H * 0.66);
    c.lineTo(W, H * 0.66);
    c.closePath();
    c.fill();
  }

  /** Dikiz aynası. */
  private drawMirror(c: CanvasRenderingContext2D, W: number, H: number): void {
    const mw = Math.max(120, W * 0.105);
    const mh = Math.max(26, H * 0.047);
    const x = W * 0.5 - mw / 2;
    const y = H * 0.018;
    // askı kolu
    c.fillStyle = '#0a0d11';
    c.fillRect(W * 0.5 - 5, 0, 10, y + 2);
    // çerçeve
    rr(c, x - 5, y - 4, mw + 10, mh + 8, 12);
    c.fillStyle = '#0a0d11';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 1.5;
    c.stroke();
    // cam
    rr(c, x, y, mw, mh, 8);
    const g = c.createLinearGradient(x, y, x + mw, y + mh);
    g.addColorStop(0, '#243040');
    g.addColorStop(0.5, '#131b26');
    g.addColorStop(1, '#0b1017');
    c.fillStyle = g;
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.beginPath();
    c.moveTo(x + mw * 0.12, y);
    c.lineTo(x + mw * 0.32, y);
    c.lineTo(x + mw * 0.2, y + mh);
    c.lineTo(x + mw * 0.06, y + mh);
    c.closePath();
    c.fill();
  }

  /* ------------------------------------------------------ gösterge paneli */

  private drawCluster(c: CanvasRenderingContext2D, W: number, H: number, d: CockpitData): void {
    const car = d.car;
    const cx = W * 0.215;
    const cw = Math.max(240, Math.min(W * 0.25, 380));
    const ch = Math.max(92, H * 0.142);
    const x0 = cx - cw / 2;
    const y0 = H * 0.612;

    // ekran zemini
    rr(c, x0 - 6, y0 - 6, cw + 12, ch + 12, 18);
    c.fillStyle = '#04060a';
    c.fill();
    c.strokeStyle = rgba(this.accent, 0.4);
    c.lineWidth = 1.5;
    c.stroke();
    rr(c, x0, y0, cw, ch, 13);
    const bg = c.createLinearGradient(0, y0, 0, y0 + ch);
    bg.addColorStop(0, '#0a1017');
    bg.addColorStop(1, '#04070b');
    c.fillStyle = bg;
    c.fill();

    const pct = Math.max(0, Math.min(1, (car.rpm - d.spec.idleRpm) / (d.spec.redlineRpm - d.spec.idleRpm)));

    // --- Vites değiştirme ışıkları (shift lights)
    const leds = 9;
    const ledY = y0 + ch * 0.1;
    const lit = pct > 0.7 ? Math.min(leds, Math.round(((pct - 0.7) / 0.3) * leds)) : 0;
    const flash = pct > 0.955 && Math.floor(performance.now() / 110) % 2 === 0;
    for (let i = 0; i < leds; i++) {
      const lx = cx + (i - (leds - 1) / 2) * (cw * 0.045);
      const on = flash || i < lit;
      const col = i < 3 ? '#3ddc84' : i < 6 ? '#ffb020' : '#ff3b3b';
      c.beginPath();
      c.arc(lx, ledY, Math.max(2.4, ch * 0.026), 0, Math.PI * 2);
      c.fillStyle = on ? col : 'rgba(255,255,255,0.10)';
      if (on) {
        c.shadowColor = col;
        c.shadowBlur = 10;
      }
      c.fill();
      c.shadowBlur = 0;
    }

    // --- Devir saati yayı
    const ax = cx;
    const ay = y0 + ch * 0.86;
    const ar = ch * 0.5;
    const a0 = Math.PI * 1.1;
    const a1 = Math.PI * 1.9;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(ax, ay, ar, a0, a1);
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = Math.max(6, ch * 0.07);
    c.stroke();
    // kırmızı bölge (redline'a yakın son %18)
    c.beginPath();
    c.arc(ax, ay, ar, a0 + (a1 - a0) * 0.84, a1);
    c.strokeStyle = 'rgba(255,64,64,0.5)';
    c.stroke();
    // değer yayı
    const rpmColor = pct < 0.72 ? rgba(this.accentSoft, 1) : pct < 0.88 ? '#ffb020' : '#ff4d4d';
    c.beginPath();
    c.arc(ax, ay, ar, a0, a0 + (a1 - a0) * Math.max(0.004, pct));
    c.strokeStyle = rpmColor;
    c.shadowColor = rpmColor;
    c.shadowBlur = 10;
    c.stroke();
    c.shadowBlur = 0;
    // çentikler
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 1.2;
    const ticks = 8;
    for (let i = 0; i <= ticks; i++) {
      const a = a0 + ((a1 - a0) * i) / ticks;
      const co = Math.cos(a);
      const si = Math.sin(a);
      c.beginPath();
      c.moveTo(ax + co * (ar + ch * 0.05), ay + si * (ar + ch * 0.05));
      c.lineTo(ax + co * (ar + ch * 0.09), ay + si * (ar + ch * 0.09));
      c.stroke();
    }
    c.lineCap = 'butt';

    // --- Vites (ortada büyük)
    const gearColor = car.gear === -1 ? '#ff5a5a' : car.gear === 0 ? '#ffc14d' : '#f4f8ff';
    const gs = ch * 0.52;
    c.save();
    c.shadowColor = car.gear === 0 ? 'rgba(255,193,77,0.5)' : 'rgba(0,0,0,0.6)';
    c.shadowBlur = 8;
    this.text(c, this.gearText, cx, y0 + ch * 0.665, gs, gearColor, 900, 'center', 'middle');
    c.restore();

    // --- Hız (sağ)
    const spd = String(Math.round(car.speedKmh));
    this.text(c, spd, x0 + cw * 0.93, y0 + ch * 0.66, ch * 0.42, '#f4f8ff', 900, 'right', 'middle');
    this.text(c, 'km/s', x0 + cw * 0.93, y0 + ch * 0.93, ch * 0.13, 'rgba(190,205,220,0.8)', 600, 'right');

    // --- Sol taraf: mod, devir sayısı, uyarılar
    const modeOn = car.auto;
    rr(c, x0 + cw * 0.045, y0 + ch * 0.46, cw * 0.13, ch * 0.17, 5);
    c.fillStyle = modeOn ? 'rgba(61,220,132,0.18)' : 'rgba(255,138,42,0.22)';
    c.fill();
    c.strokeStyle = modeOn ? 'rgba(61,220,132,0.55)' : 'rgba(255,138,42,0.65)';
    c.lineWidth = 1;
    c.stroke();
    this.text(c, modeOn ? 'OTO' : 'MAN', x0 + cw * 0.11, y0 + ch * 0.545, ch * 0.12, modeOn ? '#3ddc84' : '#ff9a3c', 800, 'center', 'middle');

    this.text(c, String(Math.round(car.rpm)), x0 + cw * 0.045, y0 + ch * 0.78, ch * 0.2, '#dfe8f2', 700, 'left', 'middle');
    this.text(c, 'dev/dk', x0 + cw * 0.045, y0 + ch * 0.93, ch * 0.115, 'rgba(190,205,220,0.7)', 600, 'left');

    // Uyarı göstergeleri
    const warns: string[] = [];
    if (car.handbrake) warns.push('EL FRENİ');
    if (car.gear === -1) warns.push('GERİ');
    if (Math.abs(car.slipRear) > 0.28 && Math.abs(car.vLong) > 4 && !car.handbrake) warns.push('KAYMA');
    if (d.weatherGrip < 0.8) warns.push('ISLAK');
    if (warns.length) {
      const wTxt = warns.join(' · ');
      this.text(c, wTxt, x0 + cw * 0.5, y0 + ch * 0.93, ch * 0.105, '#ffb020', 800, 'center');
    }
  }

  /* ----------------------------------------------------------- direksiyon */

  private drawWheel(c: CanvasRenderingContext2D, W: number, H: number, d: CockpitData): void {
    const wx = W * 0.215;
    const wy = H * 0.952;
    const R = Math.max(110, Math.min(H * 0.213, W * 0.135));
    const rot = d.car.steerAngle * 3.1;

    c.save();
    c.translate(wx, wy);
    c.rotate(rot);

    // --- F1 vites kulakçıkları (direksiyonun arkasında, onunla döner)
    for (const side of [-1, 1]) {
      const glow = side > 0 ? d.paddleUp : d.paddleDown;
      c.save();
      c.translate(side * R * 1.03, -R * 0.62);
      c.rotate(side * 0.58);
      rr(c, -R * 0.33, -R * 0.095, R * 0.66, R * 0.19, R * 0.055);
      const pg = c.createLinearGradient(0, -R * 0.085, 0, R * 0.085);
      pg.addColorStop(0, glow > 0.05 ? rgba(this.accentSoft, 0.95) : '#343b46');
      pg.addColorStop(1, glow > 0.05 ? rgba(this.accent, 0.95) : '#151a21');
      c.fillStyle = pg;
      if (glow > 0.05) {
        c.shadowColor = rgba(this.accent, 1);
        c.shadowBlur = 26 * glow;
      }
      c.fill();
      c.shadowBlur = 0;
      c.strokeStyle = glow > 0.05 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.2)';
      c.lineWidth = 1.4;
      c.stroke();
      this.text(c, side > 0 ? '+' : '−', 0, 1, R * 0.155, glow > 0.05 ? '#12151a' : '#e9eef5', 900, 'center', 'middle');
      c.restore();
    }

    // --- Kollar (Y düzeni: sol, sağ, alt)
    const spoke = c.createLinearGradient(0, -R * 0.12, 0, R * 0.5);
    spoke.addColorStop(0, '#2c333e');
    spoke.addColorStop(1, '#0d1116');
    c.fillStyle = spoke;
    c.strokeStyle = 'rgba(255,255,255,0.08)';
    c.lineWidth = 1;
    rr(c, -R * 1.0, -R * 0.095, R * 0.66, R * 0.19, R * 0.06);
    c.fill();
    c.stroke();
    rr(c, R * 0.34, -R * 0.095, R * 0.66, R * 0.19, R * 0.06);
    c.fill();
    c.stroke();
    rr(c, -R * 0.115, R * 0.1, R * 0.23, R * 0.68, R * 0.07);
    c.fill();
    c.stroke();
    // kollarda boya rengi ince şerit
    c.strokeStyle = rgba(this.accent, 0.7);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-R * 0.9, -R * 0.02);
    c.lineTo(-R * 0.46, -R * 0.02);
    c.moveTo(R * 0.46, -R * 0.02);
    c.lineTo(R * 0.9, -R * 0.02);
    c.stroke();

    // --- Jant (deri kaplama)
    const rimW = R * 0.17;
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.strokeStyle = '#0d1015';
    c.lineWidth = rimW;
    c.stroke();
    // baş parmak tutamakları (saat 9 ve 3)
    c.lineCap = 'round';
    for (const a of [0, Math.PI]) {
      c.beginPath();
      c.arc(0, 0, R, a - 0.42, a + 0.42);
      c.strokeStyle = '#161b22';
      c.lineWidth = rimW * 1.22;
      c.stroke();
    }
    c.lineCap = 'butt';
    // üst deri parlama çizgisi
    c.beginPath();
    c.arc(0, 0, R + rimW * 0.3, Math.PI * 1.15, Math.PI * 1.85);
    c.strokeStyle = 'rgba(255,255,255,0.10)';
    c.lineWidth = Math.max(1.5, R * 0.014);
    c.stroke();
    // 12 yönü boya rengi dikiş işareti
    c.beginPath();
    c.arc(0, 0, R, -Math.PI / 2 - 0.11, -Math.PI / 2 + 0.11);
    c.strokeStyle = rgba(this.accent, 0.95);
    c.lineWidth = rimW * 0.2;
    c.stroke();

    // --- Göbek
    const hubR = R * 0.34;
    c.beginPath();
    c.arc(0, 0, hubR, 0, Math.PI * 2);
    const hg = c.createRadialGradient(-hubR * 0.3, -hubR * 0.4, hubR * 0.1, 0, 0, hubR);
    hg.addColorStop(0, '#2a313c');
    hg.addColorStop(1, '#0b0e13');
    c.fillStyle = hg;
    c.fill();
    c.strokeStyle = rgba(this.accent, 0.85);
    c.lineWidth = Math.max(1.5, R * 0.014);
    c.stroke();
    // logo
    rr(c, -hubR * 0.42, -hubR * 0.34, hubR * 0.84, hubR * 0.62, hubR * 0.12);
    c.fillStyle = 'rgba(255,255,255,0.07)';
    c.fill();
    this.text(c, 'CD', 0, -hubR * 0.06, hubR * 0.42, rgba(this.accentSoft, 1), 900, 'center', 'middle');
    this.text(c, '3D', 0, hubR * 0.2, hubR * 0.14, 'rgba(255,255,255,0.55)', 700, 'center', 'middle');
    // motor çalıştırma düğmesi
    c.beginPath();
    c.arc(hubR * 0.62, hubR * 0.45, hubR * 0.13, 0, Math.PI * 2);
    c.fillStyle = rgba(this.accent, 0.95);
    c.shadowColor = rgba(this.accent, 0.9);
    c.shadowBlur = 10;
    c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.lineWidth = 1;
    c.stroke();
    // hub üstü küçük tuşlar
    c.fillStyle = 'rgba(255,255,255,0.14)';
    for (const sx of [-0.6, 0.6]) {
      rr(c, hubR * sx - hubR * 0.1, hubR * 0.3, hubR * 0.2, hubR * 0.14, hubR * 0.04);
      c.fill();
    }

    c.restore();
  }

  /* ------------------------------------------------------- orta ekran (harita) */

  private drawCenterScreen(c: CanvasRenderingContext2D, W: number, H: number, d: CockpitData): void {
    const sw = Math.max(300, Math.min(W * 0.3, 470));
    const sh = Math.max(180, H * 0.33);
    const x = W * 0.525 - sw / 2;
    const y = H * 0.63;

    // çerçeve
    rr(c, x - 9, y - 9, sw + 18, sh + 18, 20);
    c.fillStyle = '#04060a';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.13)';
    c.lineWidth = 1.5;
    c.stroke();
    c.shadowColor = 'rgba(0,0,0,0.55)';
    c.shadowBlur = 22;
    rr(c, x, y, sw, sh, 13);
    const bg = c.createLinearGradient(0, y, 0, y + sh);
    bg.addColorStop(0, '#0b1119');
    bg.addColorStop(1, '#05080c');
    c.fillStyle = bg;
    c.fill();
    c.shadowBlur = 0;

    // üst bar
    const barH = Math.max(24, sh * 0.11);
    this.text(c, 'CITY DRIVE OS', x + 12, y + barH * 0.68, barH * 0.42, rgba(this.accentSoft, 1), 800);
    const hh = Math.floor(d.hour);
    const mm = Math.round((d.hour - hh) * 60);
    const clock = `${String(hh).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    this.text(c, `${d.timeLabel} ${clock} · ${d.weatherLabel}`, x + sw - 12, y + barH * 0.68, barH * 0.4, 'rgba(200,214,228,0.9)', 600, 'right');
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fillRect(x + 8, y + barH, sw - 16, 1);

    const pad = 8;
    const mapY = y + barH + pad;
    const mh = sh - barH - pad * 2;
    const mw = (sw - pad * 2) * 0.59;
    const mapX = x + pad;

    this.drawMap(c, mapX, mapY, mw, mh, d);

    // --- Bilgi sütunu
    const ix = mapX + mw + 11;
    const iw = x + sw - pad - ix;
    let iy = mapY + 2;

    this.text(c, 'VİTES', ix, iy + 9, 10.5, 'rgba(170,188,206,0.85)', 700);
    const gearCol = d.car.gear === -1 ? '#ff5a5a' : d.car.gear === 0 ? '#ffc14d' : '#f4f8ff';
    this.text(c, this.gearText, ix, iy + 44, 44, gearCol, 900);
    // mod etiketi
    const pillW = Math.min(iw, 44);
    rr(c, ix + 48, iy + 20, pillW - 4, 19, 9);
    c.fillStyle = d.car.auto ? 'rgba(61,220,132,0.16)' : 'rgba(255,138,42,0.2)';
    c.fill();
    this.text(c, d.car.auto ? 'OTO' : 'MAN', ix + 48 + (pillW - 4) / 2, iy + 30, 10, d.car.auto ? '#3ddc84' : '#ff9a3c', 800, 'center', 'middle');
    iy += 54;

    this.text(c, 'HIZ', ix, iy + 9, 10.5, 'rgba(170,188,206,0.85)', 700);
    this.text(c, String(Math.round(d.car.speedKmh)), ix, iy + 40, 34, '#f4f8ff', 900);
    this.text(c, 'km/s', ix + iw, iy + 40, 11, 'rgba(170,188,206,0.9)', 600, 'right');
    iy += 48;

    this.text(c, 'DEVİR', ix, iy + 8, 10.5, 'rgba(170,188,206,0.85)', 700);
    this.text(c, String(Math.round(d.car.rpm)), ix + iw, iy + 9, 13, '#e7eef7', 700, 'right');
    iy += 15;
    const pct = Math.max(0, Math.min(1, (d.car.rpm - d.spec.idleRpm) / (d.spec.redlineRpm - d.spec.idleRpm)));
    rr(c, ix, iy, iw, 7, 4);
    c.fillStyle = 'rgba(255,255,255,0.1)';
    c.fill();
    rr(c, ix, iy, Math.max(4, iw * pct), 7, 4);
    c.fillStyle = pct < 0.72 ? rgba(this.accentSoft, 1) : pct < 0.88 ? '#ffb020' : '#ff4d4d';
    c.fill();
    iy += 22;

    // yön / pusula
    const deg = (((d.car.heading * 180) / Math.PI) % 360 + 360) % 360;
    const dir = COMPASS[Math.round(deg / 45) % 8];
    this.text(c, 'YÖN', ix, iy + 9, 10.5, 'rgba(170,188,206,0.85)', 700);
    this.text(c, `${dir} ${Math.round(deg)}°`, ix + iw, iy + 10, 13, '#e7eef7', 700, 'right');
    iy += 22;

    this.text(c, 'YOL TUTUŞ', ix, iy + 9, 10.5, 'rgba(170,188,206,0.85)', 700);
    const grip = Math.round(d.weatherGrip * 100);
    this.text(c, `%${grip}`, ix + iw, iy + 10, 13, grip < 80 ? '#ffb020' : '#3ddc84', 700, 'right');
  }

  private drawMap(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, d: CockpitData): void {
    c.save();
    rr(c, x, y, w, h, 9);
    c.clip();
    c.fillStyle = '#0d141c';
    c.fillRect(x, y, w, h);

    const z = 17;
    const n = 2 ** z;
    const lat = d.car.lat;
    const lon = d.car.lon;
    const xf = ((lon + 180) / 360) * n;
    const latRad = (lat * Math.PI) / 180;
    const yf = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
    const tilePx = Math.max(w, h) * 1.12;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const tx = Math.floor(xf);
    const ty = Math.floor(yf);
    const range = Math.ceil(Math.max(w, h) / 2 / tilePx) + 1;
    for (let i = -range; i <= range; i++) {
      for (let j = -range; j <= range; j++) {
        const yy = ty + j;
        if (yy < 0 || yy >= n) continue;
        const img = this.tileImg(z, (((tx + i) % n) + n) % n, yy);
        if (img.complete && img.naturalWidth > 0) {
          c.drawImage(img, cx + (tx + i - xf) * tilePx, cy + (yy - yf) * tilePx, tilePx + 0.6, tilePx + 0.6);
        }
      }
    }

    // ekran tonu
    const g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(6,12,20,0.08)');
    g.addColorStop(1, 'rgba(6,12,20,0.42)');
    c.fillStyle = g;
    c.fillRect(x, y, w, h);

    // menzil halkası
    c.beginPath();
    c.arc(cx, cy, Math.min(w, h) * 0.2, 0, Math.PI * 2);
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 1;
    c.setLineDash([4, 4]);
    c.stroke();
    c.setLineDash([]);

    // araç oku
    c.save();
    c.translate(cx, cy);
    c.rotate(d.car.heading);
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(8.5, 9.5);
    c.lineTo(0, 4.5);
    c.lineTo(-8.5, 9.5);
    c.closePath();
    c.shadowColor = 'rgba(0,0,0,0.75)';
    c.shadowBlur = 7;
    c.fillStyle = '#ffffff';
    c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = rgba(this.accent, 1);
    c.lineWidth = 2.4;
    c.stroke();
    c.restore();

    // pusula
    c.beginPath();
    c.arc(x + w - 17, y + 17, 12, 0, Math.PI * 2);
    c.fillStyle = 'rgba(8,12,18,0.78)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 1;
    c.stroke();
    this.text(c, 'K', x + w - 17, y + 17.5, 11, '#ff9a3c', 800, 'center', 'middle');

    // konum etiketi
    const maxW = w - 14;
    let label = d.place;
    c.font = `700 11px ${FONT}`;
    while (label.length > 4 && c.measureText(label).width > maxW - 16) label = label.slice(0, -2);
    if (label !== d.place) label = label.trimEnd() + '…';
    const lw = Math.min(maxW, c.measureText(label).width + 16);
    rr(c, x + 7, y + h - 28, lw, 21, 6);
    c.fillStyle = 'rgba(8,12,18,0.82)';
    c.fill();
    this.text(c, label, x + 15, y + h - 17.5, 11, '#e7eef7', 700, 'left', 'middle');

    c.restore();
  }

  /* ------------------------------------------------------- yolcu ekranı */

  private drawSideScreen(c: CanvasRenderingContext2D, W: number, H: number, d: CockpitData): void {
    const sw = Math.max(240, Math.min(W * 0.245, 360));
    const sh = Math.max(170, H * 0.3);
    const x = W * 0.845 - sw / 2;
    const y = H * 0.648;
    const car = d.car;

    rr(c, x - 9, y - 9, sw + 18, sh + 18, 20);
    c.fillStyle = '#04060a';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.13)';
    c.lineWidth = 1.5;
    c.stroke();
    c.shadowColor = 'rgba(0,0,0,0.55)';
    c.shadowBlur = 22;
    rr(c, x, y, sw, sh, 13);
    const bg = c.createLinearGradient(0, y, 0, y + sh);
    bg.addColorStop(0, '#0b1119');
    bg.addColorStop(1, '#05080c');
    c.fillStyle = bg;
    c.fill();
    c.shadowBlur = 0;

    // başlık
    this.text(c, d.spec.name.toUpperCase(), x + 12, y + 20, 12.5, rgba(this.accentSoft, 1), 800);
    this.text(c, d.spec.klass, x + sw - 12, y + 20, 10.5, 'rgba(170,188,206,0.9)', 600, 'right');
    c.fillStyle = 'rgba(255,255,255,0.08)';
    c.fillRect(x + 8, y + 27, sw - 16, 1);

    // --- Sol: yolculuk bilgileri
    const meters = d.trip.dist;
    const distTxt = meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
    const mins = Math.floor(d.trip.time / 60);
    const secs = Math.floor(d.trip.time % 60);
    const timeTxt = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const avg = d.trip.time > 1 ? (meters / d.trip.time) * 3.6 : 0;
    const rows: [string, string][] = [
      ['MESAFE', distTxt],
      ['SÜRE', timeTxt],
      ['ORT. HIZ', `${Math.round(avg)} km/s`],
      ['EN YÜKSEK', `${Math.round(d.trip.top)} km/s`],
    ];
    let ry = y + 44;
    for (const [label, val] of rows) {
      this.text(c, label, x + 12, ry, 9.5, 'rgba(160,178,196,0.85)', 700);
      this.text(c, val, x + 12, ry + 15, 14, '#e7eef7', 700);
      ry += 27;
    }

    // --- Sağ üst: G-metre
    const gr = Math.min(40, sh * 0.2);
    const gx = x + sw - gr - 22;
    const gy = y + 34 + gr + 4;
    c.beginPath();
    c.arc(gx, gy, gr, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.035)';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 1.2;
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.09)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gx - gr, gy);
    c.lineTo(gx + gr, gy);
    c.moveTo(gx, gy - gr);
    c.lineTo(gx, gy + gr);
    c.stroke();
    c.beginPath();
    c.arc(gx, gy, gr * 0.5, 0, Math.PI * 2);
    c.stroke();
    const maxG = 8;
    const px = gx + Math.max(-1, Math.min(1, car.accelLat / maxG)) * gr;
    const py = gy - Math.max(-1, Math.min(1, car.accelLong / maxG)) * gr;
    c.beginPath();
    c.arc(px, py, 5, 0, Math.PI * 2);
    c.fillStyle = rgba(this.accentSoft, 1);
    c.shadowColor = rgba(this.accent, 1);
    c.shadowBlur = 12;
    c.fill();
    c.shadowBlur = 0;
    this.text(c, 'G-METRE', gx, gy + gr + 14, 9.5, 'rgba(160,178,196,0.85)', 700, 'center');

    // --- Alt: gaz / fren / direksiyon çubukları
    const bx = x + 12;
    const bw = sw - 24;
    let by = y + sh - 74;
    const bar = (label: string, v: number, color: string, center = false): void => {
      this.text(c, label, bx, by + 7, 9.5, 'rgba(160,178,196,0.85)', 700);
      const x0 = bx + 58;
      const w0 = bw - 58 - 34;
      rr(c, x0, by, w0, 7, 4);
      c.fillStyle = 'rgba(255,255,255,0.1)';
      c.fill();
      const vv = Math.max(0, Math.min(1, v));
      if (center) {
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.fillRect(x0 + w0 / 2 - 0.5, by, 1, 7);
        const half = (w0 / 2) * vv;
        if (half > 0.5) {
          rr(c, vv >= 0 ? x0 + w0 / 2 : x0 + w0 / 2 - half, by, Math.max(2, half), 7, 3);
          c.fillStyle = color;
          c.fill();
        }
      } else {
        rr(c, x0, by, Math.max(2, w0 * vv), 7, 4);
        c.fillStyle = color;
        c.fill();
      }
      this.text(c, `${Math.round(vv * 100)}%`, bx + bw, by + 7, 9.5, 'rgba(215,226,238,0.9)', 700, 'right');
      by += 16;
    };
    bar('GAZ', car.throttleSm, '#3ddc84');
    bar('FREN', car.brakeSm, '#ff5a5a');
    bar('DİREKSİYON', Math.max(-1, Math.min(1, car.steerSm)), rgba(this.accentSoft, 1), true);

    // alt bilgi satırı
    this.text(c, `${d.weatherLabel} · Tutuş %${Math.round(d.weatherGrip * 100)}`, x + 12, y + sh - 10, 10, 'rgba(160,178,196,0.9)', 600);
  }

  /* ---------------------------------------------------- orta konsol detayları */

  private drawConsole(c: CanvasRenderingContext2D, W: number, H: number, d: CockpitData): void {
    const cx = W * 0.525;
    const y = H * 0.972;

    // vites seçici şeridi: P R N D
    const items: { t: string; on: boolean; col: string }[] = [
      { t: 'P', on: false, col: '#e7eef7' },
      { t: 'R', on: d.car.gear === -1, col: '#ff5a5a' },
      { t: 'N', on: d.car.gear === 0, col: '#ffc14d' },
      { t: 'D', on: d.car.gear >= 1, col: '#3ddc84' },
      { t: d.car.auto ? 'OTO' : 'MAN', on: true, col: '#ff9a3c' },
    ];
    const bw = Math.max(30, W * 0.026);
    const gap = 8;
    const total = items.length * bw + (items.length - 1) * gap;
    let x = cx - total / 2;
    for (const it of items) {
      rr(c, x, y - 22, it.t.length > 1 ? bw * 1.25 : bw, 22, 7);
      c.fillStyle = it.on ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.035)';
      c.fill();
      if (it.on) {
        c.strokeStyle = it.col;
        c.lineWidth = 1.6;
        c.stroke();
        c.shadowColor = it.col;
        c.shadowBlur = 8;
      }
      this.text(c, it.t, x + (it.t.length > 1 ? bw * 1.25 : bw) / 2, y - 10.5, 12, it.on ? it.col : 'rgba(160,178,196,0.6)', 800, 'center', 'middle');
      c.shadowBlur = 0;
      x += (it.t.length > 1 ? bw * 1.25 : bw) + gap;
    }

    // konsol yan detayları: ambiyans çizgisi ve düğmeler
    c.strokeStyle = rgba(this.accent, 0.35);
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(W * 0.36, y - 34);
    c.lineTo(W * 0.475, y - 34);
    c.moveTo(W * 0.575, y - 34);
    c.lineTo(W * 0.69, y - 34);
    c.stroke();

    // dörtlü flaşör ve start düğmesi
    const hx = W * 0.355;
    c.beginPath();
    c.arc(hx, y - 12, 9, 0, Math.PI * 2);
    c.fillStyle = '#141920';
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 1;
    c.stroke();
    c.beginPath();
    c.moveTo(hx, y - 18);
    c.lineTo(hx + 6, y - 8);
    c.lineTo(hx - 6, y - 8);
    c.closePath();
    c.fillStyle = 'rgba(255,90,90,0.75)';
    c.fill();
  }
}
