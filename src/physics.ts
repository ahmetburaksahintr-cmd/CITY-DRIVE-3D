import type { CarSpec } from './cars';

export interface CarInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
}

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
  s.shiftTimer = Math.max(0, s.shiftTimer - dt);
  s.throttleSm += (clamp(input.throttle, 0, 1) - s.throttleSm) * Math.min(1, dt * 9);
  s.brakeSm += (clamp(input.brake, 0, 1) - s.brakeSm) * Math.min(1, dt * 12);
  s.steerSm += (clamp(input.steer, -1, 1) - s.steerSm) * Math.min(1, dt * 7);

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
  let fDrive = 0;
  if (ratioAbs > 0 && s.rpm < spec.redlineRpm && throttle > 0.01) {
    const torque = spec.maxTorque * factor * throttle * clutch;
    fDrive = ((torque * ratioAbs * spec.finalDrive * spec.efficiency) / spec.wheelRadius) * Math.sign(ratio);
  }
  const tractionMax = spec.grip * spec.mass * G * spec.driveBias;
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
  const brakeMag =
    (moving ? 1 : 0) * (brake * spec.brakeForce + (input.handbrake ? 0.4 * spec.mass * G : 0));
  const brakeForce = Math.sign(s.vLong) * brakeMag * clutch;

  // --- Lastik yan kuvvetleri (bicycle model + kayma)
  const a = spec.cgFront;
  const b = spec.cgRear;
  const L = a + b;
  const Fzf = (spec.mass * G * b) / L;
  const Fzr = (spec.mass * G * a) / L;
  const speedAbs = Math.abs(s.vLong);

  const steerMaxNow = spec.steerMax / (1 + speedAbs * 0.045);
  s.steerAngle += (s.steerSm * steerMaxNow - s.steerAngle) * Math.min(1, dt * 12);
  const delta = s.steerAngle;
  const dir = s.vLong >= 0 ? 1 : -1;

  // Stabilite yardımı: lastik tutunmasının izin verdiğinden hızlı dönüşü engelle
  const yawLimit = (spec.grip * 1.15 * G) / Math.max(speedAbs, 2);
  if (Math.abs(s.yawRate) > yawLimit) s.yawRate = Math.sign(s.yawRate) * yawLimit;

  const slipF = Math.atan2(s.vLat + s.yawRate * a, speedAbs + 1.0) - delta * dir;
  const slipR = Math.atan2(s.vLat - s.yawRate * b, speedAbs + 1.0);

  const rwd = spec.driveBias < 0.75;
  const muF = spec.grip;
  const muR =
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

  // --- Direksiyon bırakılınca savrulmayı toparla (stabilite yardımı)
  if (Math.abs(s.steerSm) < 0.15 && !input.handbrake) {
    s.yawRate *= Math.max(0, 1 - dt * 1.1);
    s.vLat *= Math.max(0, 1 - dt * 0.7);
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

  s.slipFront = slipF;
  s.slipRear = slipR;
  s.speedKmh = speedAbs * 3.6;
}
