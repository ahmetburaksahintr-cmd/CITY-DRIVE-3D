import type { CarSpec } from './cars';

export interface CarInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  /** Hava durumu yol tutunma çarpanı (ıslak yol = 0.72). */
  gripScale?: number;
  /** Direksiyon kalibrasyonu: tam kilide ulaşma hızı (1/sn). */
  steerRate?: number;
  /** Direksiyon kalibrasyonu: bırakınca kendine toplama hızı (1/sn). */
  steerReturn?: number;
  /** Dönüş yardımı 0..1: savrulmayı azaltır, şeritte tutar. */
  assist?: number;
  /** Hıza göre direksiyon kısıtı çarpanı. */
  speedSens?: number;
}

/** Klavye için yumuşak varsayılan kalibrasyon. */
export const DEFAULT_CALIB = { steerRate: 2.4, steerReturn: 4.4, assist: 0.6, speedSens: 1 };

export interface CarState {
  lon: number;
  lat: number;
  alt: number;
  /** Radyan, kuzeyden saat yönünde (Cesium heading). */
  heading: number;
  /** Gövde çerçevesinde ileri hız (m/s), geri viteste negatif. */
  vLong: number;
  /** Gövde çerçevesinde sağa doğru yan hız (m/s). */
  vLat: number;
  /** Sağa dönüş pozitif (rad/s). */
  yawRate: number;
  gear: number;
  rpm: number;
  shiftTimer: number;
  stopTimer: number;
  auto: boolean;
  /** El freni basılı mı (gösterge paneli uyarısı için). */
  handbrake: boolean;
  steerAngle: number;
  steerSm: number;
  throttleSm: number;
  brakeSm: number;
  wheelSpin: number;
  slipFront: number;
  slipRear: number;
  roll: number;
  pitch: number;
  speedKmh: number;
  /** Gövde çerçevesinde yanal ivme (m/s², sağa pozitif) — G-metre için. */
  accelLat: number;
  /** Gövde çerçevesinde boylamsal ivme (m/s², ileri pozitif). */
  accelLong: number;
}

const G = 9.81;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createCarState(lon: number, lat: number, heading: number, auto = true): CarState {
  return {
    lon,
    lat,
    alt: 0,
    heading,
    vLong: 0,
    vLat: 0,
    yawRate: 0,
    gear: 1,
    rpm: 900,
    shiftTimer: 0,
    stopTimer: 0,
    auto,
    handbrake: false,
    steerAngle: 0,
    steerSm: 0,
    throttleSm: 0,
    brakeSm: 0,
    wheelSpin: 0,
    slipFront: 0,
    slipRear: 0,
    roll: 0,
    pitch: 0,
    speedKmh: 0,
    accelLat: 0,
    accelLong: 0,
  };
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function engineFactor(rpm: number, spec: CarSpec): number {
  const idle = spec.idleRpm;
  const red = spec.redlineRpm;
  const x = clamp((rpm - idle) / (red - idle), 0, 1);
  const p = clamp((spec.peakRpm - idle) / (red - idle), 0.05, 0.95);
  const v = x < p ? 0.62 + 0.38 * (x / p) : 1 - 0.55 * Math.pow((x - p) / (1 - p), 1.6);
  return Math.max(0.1, v);
}

function ratioFor(spec: CarSpec, gear: number): number {
  if (gear === -1) return -spec.reverseRatio;
  if (gear === 0) return 0;
  return spec.gears[gear - 1] ?? 0;
}

/**
 * Bir fizik adımı. dt küçük olmalı (1/120 sn önerilir).
 * shiftUp / shiftDown yalnızca manuel modda, basıldığı karede true verilir.
 */
export function stepCar(
  s: CarState,
  spec: CarSpec,
  input: CarInput,
  dt: number,
  shiftUp: boolean,
  shiftDown: boolean,
): void {
  const n = spec.gears.length;
  s.handbrake = input.handbrake;
  const steerRate = clamp(input.steerRate ?? DEFAULT_CALIB.steerRate, 0.6, 8);
  const steerReturn = clamp(input.steerReturn ?? DEFAULT_CALIB.steerReturn, 0.6, 12);
  const assist = clamp(input.assist ?? DEFAULT_CALIB.assist, 0, 1);
  const speedSens = clamp(input.speedSens ?? DEFAULT_CALIB.speedSens, 0.2, 2.5);
  const gripScale = clamp(input.gripScale ?? 1, 0.3, 1.2);

  s.shiftTimer = Math.max(0, s.shiftTimer - dt);
  s.throttleSm += (clamp(input.throttle, 0, 1) - s.throttleSm) * Math.min(1, dt * 9);
  s.brakeSm += (clamp(input.brake, 0, 1) - s.brakeSm) * Math.min(1, dt * 12);

  // --- Direksiyon girişi: klavye için yumuşak artış (anlık kırma yok), bırakınca hızlı toparlama.
  const steerTarget = clamp(input.steer, -1, 1);
  const returning = Math.abs(steerTarget) < Math.abs(s.steerSm) || steerTarget * s.steerSm < 0;
  const rate = returning ? steerReturn : steerRate * (0.5 + 0.5 * Math.abs(steerTarget));
  const dSteer = steerTarget - s.steerSm;
  const maxStep = rate * dt;
  s.steerSm += Math.abs(dSteer) <= maxStep ? dSteer : Math.sign(dSteer) * maxStep;

  // --- Manuel vites değişimi
  if (!s.auto) {
    if (shiftUp && s.gear < n && s.shiftTimer <= 0 && !(s.gear === 0 && s.vLong < -1.0)) {
      s.gear += 1;
      s.shiftTimer = 0.22;
    }
    if (shiftDown && s.gear > -1 && s.shiftTimer <= 0 && !(s.gear === 1 && s.vLong > 1.0)) {
      s.gear -= 1;
      s.shiftTimer = 0.22;
    }
  }

  // --- Geri viteste S gaz, W fren olur
  let throttle = s.throttleSm;
  let brake = s.brakeSm;
  if (s.gear === -1) {
    throttle = s.brakeSm;
    brake = s.throttleSm;
  }

  // --- Vites oranı ve devir
  let ratio = ratioFor(spec, s.gear);
  const omegaWheel = s.vLong / spec.wheelRadius;
  let rpm = Math.abs(omegaWheel * ratio * spec.finalDrive) * (60 / (2 * Math.PI));
  const upRpm = spec.peakRpm + (spec.redlineRpm - spec.peakRpm) * 0.6;
  const downRpm = Math.max(spec.idleRpm + 500, spec.peakRpm * 0.42);

  // --- Otomatik şanzıman
  if (s.auto) {
    if (s.gear === -1) {
      if (brake > 0.3 && s.vLong > -0.6) {
        s.gear = 0;
        s.shiftTimer = 0.25;
      }
    } else {
      if (s.gear === 0 && (throttle > 0.05 || s.vLong > 0.5)) s.gear = 1;
      if (s.gear >= 1) {
        if (rpm > upRpm && s.gear < n && s.shiftTimer <= 0 && throttle > 0.1) {
          s.gear += 1;
          s.shiftTimer = 0.32;
        } else if (s.gear > 1 && rpm < downRpm && s.shiftTimer <= 0) {
          s.gear -= 1;
          s.shiftTimer = 0.28;
        }
        if (Math.abs(s.vLong) < 0.3 && brake > 0.35 && throttle < 0.08) {
          s.stopTimer += dt;
          if (s.stopTimer > 0.45) {
            s.gear = -1;
            s.shiftTimer = 0.3;
            s.stopTimer = 0;
          }
        } else {
          s.stopTimer = 0;
        }
      }
    }
    ratio = ratioFor(spec, s.gear);
    rpm = Math.abs(omegaWheel * ratio * spec.finalDrive) * (60 / (2 * Math.PI));
  }

  // --- Devir göstergesi
  const moving = Math.abs(s.vLong) > 0.02;
  let targetRpm: number;
  if (s.gear === 0 || Math.abs(s.vLong) <= 0.6) {
    targetRpm = Math.min(
      spec.redlineRpm,
      spec.idleRpm + throttle * (spec.peakRpm - spec.idleRpm) * 0.75 + Math.abs(omegaWheel) * 30,
    );
  } else {
    targetRpm = clamp(rpm, spec.idleRpm, spec.redlineRpm);
  }
  s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * 12);

  // --- Motor torku ve çekiş kuvveti
  const ratioAbs = Math.abs(ratio);
  const factor = engineFactor(s.rpm, spec);
  const clutch = s.shiftTimer > 0 ? 0.12 : 1;
  // Gerçek vites devri: kesici (rev limiter) bu devri aşınca motoru keser
  const gearRpm = Math.abs(omegaWheel * ratio * spec.finalDrive) * (60 / (2 * Math.PI));
  const limiter = ratio > 0 ? gearRpm < spec.redlineRpm : true;
  let fDrive = 0;
  if (ratioAbs > 0 && limiter && s.rpm < spec.redlineRpm && throttle > 0.01) {
    const torque = spec.maxTorque * factor * throttle * clutch;
    fDrive = ((torque * ratioAbs * spec.finalDrive * spec.efficiency) / spec.wheelRadius) * Math.sign(ratio);
  }
  const tractionMax = gripScale * spec.grip * spec.mass * G * spec.driveBias;
  const spin = Math.max(0, Math.abs(fDrive) - tractionMax) / Math.max(1, tractionMax);
  s.wheelSpin += (spin - s.wheelSpin) * Math.min(1, dt * 10);
  if (Math.abs(fDrive) > tractionMax) fDrive = Math.sign(fDrive) * tractionMax;

  // --- Dirençler
  const drag = 0.5 * 1.225 * spec.dragArea * s.vLong * Math.abs(s.vLong);
  const rolling = moving ? spec.rollingResistance * spec.mass * G * Math.sign(s.vLong) : 0;
  let engineBrake = 0;
  if (throttle < 0.05 && ratioAbs > 0 && s.shiftTimer <= 0 && moving) {
    engineBrake =
      Math.sign(s.vLong) *
      ((spec.maxTorque * 0.1 * factor * ratioAbs * spec.finalDrive) / spec.wheelRadius);
  }
  // Fren kuvveti lastik tutunmasıyla sınırlıdır: ıslak yolda fren mesafesi uzar.
  const gripBrakeMax = gripScale * spec.grip * spec.mass * G * 1.15;
  const brakeMag =
    (moving ? 1 : 0) * (brake * Math.min(spec.brakeForce, gripBrakeMax) + (input.handbrake ? 0.4 * gripScale * spec.mass * G : 0));
  const brakeForce = Math.sign(s.vLong) * brakeMag * clutch;

  // --- Lastik yan kuvvetleri (bicycle model + kayma)
  const a = spec.cgFront;
  const b = spec.cgRear;
  const L = a + b;
  const Fzf = (spec.mass * G * b) / L;
  const Fzr = (spec.mass * G * a) / L;
  const speedAbs = Math.abs(s.vLong);

  // Hız arttıkça direksiyon kilidi azalır: yüksek hızda küçük hareket = küçük tepki
  const steerMaxNow = spec.steerMax / (1 + speedAbs * 0.05 * speedSens);
  s.steerAngle += (s.steerSm * steerMaxNow - s.steerAngle) * Math.min(1, dt * 10);
  const delta = s.steerAngle;
  const dir = s.vLong >= 0 ? 1 : -1;

  // Fiziksel dönüş sınırı: lastik tutunmasının izin verdiğinden hızlı dönüş olmaz
  const yawLimit = (gripScale * spec.grip * 1.15 * G) / Math.max(speedAbs, 2);
  if (Math.abs(s.yawRate) > yawLimit) s.yawRate = Math.sign(s.yawRate) * yawLimit;

  const slipF = Math.atan2(s.vLat + s.yawRate * a, speedAbs + 1.0) - delta * dir;
  const slipR = Math.atan2(s.vLat - s.yawRate * b, speedAbs + 1.0);

  const rwd = spec.driveBias < 0.75;
  const muF = gripScale * spec.grip;
  const muR =
    gripScale *
    spec.grip *
    (input.handbrake ? 0.32 : 1) *
    (rwd && s.wheelSpin > 0.1 ? Math.max(0.5, 1 - s.wheelSpin * 0.35) : 1);

  const Fyf = -muF * Fzf * Math.tanh(9 * slipF);
  const Fyr = -muR * Fzr * Math.tanh(9 * slipR);

  // --- Hareket denklemleri (gövde çerçevesi: x ileri, y sağ)
  const Fx = fDrive - drag - rolling - engineBrake - brakeForce;
  const axBody = (Fx - Fyf * Math.sin(delta)) / spec.mass + s.yawRate * s.vLat;
  const ayBody = (Fyf * Math.cos(delta) + Fyr) / spec.mass - s.yawRate * s.vLong;
  const yawAcc = (a * Fyf * Math.cos(delta) - b * Fyr) / spec.inertia;

  const prevLong = s.vLong;
  s.vLong += axBody * dt;
  if (
    Math.abs(prevLong) > 0.05 &&
    Math.sign(s.vLong) !== Math.sign(prevLong) &&
    (brake > 0.02 || (throttle < 0.05 && Math.abs(fDrive) < 1))
  ) {
    s.vLong = 0;
  }
  // Geri vites hız sınırı (~29 km/s)
  if (s.gear === -1 && s.vLong < -8) s.vLong = -8;
  s.vLat += ayBody * dt;
  s.yawRate += yawAcc * dt;

  // --- Dönüş yardımı: aracı direksiyonun istediği yöne yumuşakça çeker, savrulmayı keser.
  if (assist > 0 && !input.handbrake && s.vLong > 0.5) {
    const yawKin = clamp((s.vLong / L) * Math.tan(delta), -yawLimit, yawLimit);
    s.yawRate += (yawKin - s.yawRate) * Math.min(1, dt * assist * 3.2);
    s.vLat *= Math.max(0, 1 - dt * assist * 1.9);
  }

  // --- Direksiyon bırakılınca savrulmayı toparla (stabilite yardımı)
  if (Math.abs(s.steerSm) < 0.15 && !input.handbrake) {
    const k = 1 - assist * 0.5;
    s.yawRate *= Math.max(0, 1 - dt * 1.1 * k);
    s.vLat *= Math.max(0, 1 - dt * 0.7 * k);
  }

  // --- Düşük hızda denge
  if (Math.abs(s.vLong) < 0.6 && throttle < 0.05) {
    s.vLat *= Math.max(0, 1 - dt * 8);
    s.yawRate *= Math.max(0, 1 - dt * 6);
    if (Math.abs(s.vLong) < 0.12) s.vLong = 0;
  }

  // --- Konum güncellemesi
  const sh = Math.sin(s.heading);
  const ch = Math.cos(s.heading);
  const east = s.vLong * sh + s.vLat * ch;
  const north = s.vLong * ch - s.vLat * sh;
  const cosLat = Math.max(0.15, Math.cos((s.lat * Math.PI) / 180));
  s.lon += (east * dt) / (111320 * cosLat);
  s.lat += (north * dt) / 110540;
  s.heading = wrapAngle(s.heading + s.yawRate * dt);

  // --- Görsel yatış (roll) ve şahlanma (pitch)
  const latAcc = (Fyf * Math.cos(delta) + Fyr) / spec.mass;
  const longAcc = (Fx - Fyf * Math.sin(delta)) / spec.mass;
  const rollTarget = clamp(-latAcc * 0.008, -0.1, 0.1);
  const pitchTarget = clamp(longAcc * 0.006, -0.06, 0.06);
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * 6);
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 6);
  s.accelLat += (latAcc - s.accelLat) * Math.min(1, dt * 8);
  s.accelLong += (longAcc - s.accelLong) * Math.min(1, dt * 8);

  s.slipFront = slipF;
  s.slipRear = slipR;
  s.speedKmh = speedAbs * 3.6;
}

/** Menüdeki performans etiketleri için basit düz yol simülasyonu (tam gaz, otomatik vites). */
export function estimatePerf(spec: CarSpec): { zeroTo100: number; topSpeed: number } {
  const s = createCarState(0, 0, 0, true);
  s.gear = 1;
  s.rpm = spec.idleRpm;
  const input: CarInput = { throttle: 1, brake: 0, steer: 0, handbrake: false, assist: 0.6 };
  const dt = 1 / 120;
  let t = 0;
  let zeroTo100 = 0;
  let top = 0;
  let sinceGain = 0;
  for (let i = 0; i < 120 * 70; i++) {
    stepCar(s, spec, input, dt, false, false);
    t += dt;
    if (!zeroTo100 && s.speedKmh >= 100) zeroTo100 = t;
    if (s.speedKmh > top + 0.05) {
      top = s.speedKmh;
      sinceGain = 0;
    } else {
      sinceGain += dt;
    }
    if (t > 20 && sinceGain > 3) break; // son hıza ulaşıldı
  }
  return { zeroTo100, topSpeed: top };
}
