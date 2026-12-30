// Fizik ve araç performans testi: `bun tools/sim_test.ts`
import { CARS } from '../src/cars';
import { createCarState, stepCar, estimatePerf, DEFAULT_CALIB, type CarInput, type CarState } from '../src/physics';
import type { CarSpec } from '../src/cars';

function input(partial: Partial<CarInput>): CarInput {
  return { throttle: 0, brake: 0, steer: 0, handbrake: false, ...DEFAULT_CALIB, ...partial };
}

function simulate(spec: CarSpec, auto: boolean, script: (t: number, s: CarState, i: CarInput) => void, seconds: number) {
  const s = createCarState(0, 0, 0, auto);
  s.gear = 1;
  s.rpm = spec.idleRpm;
  const dt = 1 / 120;
  const log: { t: number; kmh: number; heading: number; vLat: number }[] = [];
  let inp = input({});
  for (let i = 0; i < seconds * 120; i++) {
    const t = i * dt;
    script(t, s, inp);
    stepCar(s, spec, inp, dt, false, false);
    if (i % 120 === 0) log.push({ t, kmh: s.speedKmh, heading: s.heading, vLat: s.vLat });
  }
  return { s, log };
}

console.log('=== Performans (tam gaz, otomatik) ===');
for (const c of CARS) {
  const p = estimatePerf(c);
  console.log(
    `${c.id.padEnd(10)} ${c.name.padEnd(15)} 0-100: ${p.zeroTo100.toFixed(1).padStart(5)} sn  son hız: ${p.topSpeed.toFixed(0).padStart(3)} km/s`,
  );
}

const teal = CARS[0];
console.log('\n=== Klavye direksiyon testi (teal, 30 km/s sabit gaz) ===');
// A tuşuna 0.1 sn kısa dokunma: 2 sn sonra heading değişimi
for (const tap of [0.05, 0.1, 0.2, 0.5, 1.0]) {
  const { s } = simulate(
    teal,
    true,
    (t, _s, i) => {
      if (t < 4) {
        i.throttle = 1;
        i.steer = 0;
      } else {
        i.throttle = 0.35;
        i.steer = t < 4 + tap ? -1 : 0;
      }
    },
    8,
  );
  console.log(`dokunma ${tap.toFixed(2)} sn → 4 sn sonra yön değişimi: ${((s.heading * 180) / Math.PI).toFixed(1)}°  hız: ${s.speedKmh.toFixed(0)} km/s  vLat: ${s.vLat.toFixed(2)}`);
}

// Tam kilit 1.5 sn basılı: dönüş yarıçapı ve savrulma
{
  const { s, log } = simulate(
    teal,
    true,
    (t, _s, i) => {
      if (t < 4) { i.throttle = 1; i.steer = 0; }
      else if (t < 5.5) { i.throttle = 0.3; i.steer = -1; }
      else { i.throttle = 0.3; i.steer = 0; }
    },
    9,
  );
  const at55 = log[5];
  console.log(`1.5 sn tam sol: 5.5 sn'de hız ${at55.kmh.toFixed(0)}, yön ${((at55.heading * 180) / Math.PI).toFixed(0)}°, vLat ${at55.vLat.toFixed(2)}; 9 sn sonra vLat ${s.vLat.toFixed(2)}, yawRate ${s.yawRate.toFixed(3)}`);
}

// Islak zemin fren mesafesi karşılaştırması (100 → 0)
console.log('\n=== Fren mesafesi (100 km/s → 0) kuru / yağmurlu ===');
for (const grip of [1, 0.72]) {
  let dist = 0;
  let t100 = 0;
  const s = createCarState(0, 0, 0, true);
  s.gear = 1;
  s.vLong = 0;
  s.rpm = teal.idleRpm;
  const dt = 1 / 120;
  const acc = input({ throttle: 1, gripScale: grip });
  let i = 0;
  for (; i < 120 * 30; i++) {
    stepCar(s, teal, acc, dt, false, false);
    if (s.speedKmh >= 100) break;
  }
  t100 = i * dt;
  const brk = input({ brake: 1, gripScale: grip });
  let tBrake = 0;
  for (i = 0; i < 120 * 20; i++) {
    stepCar(s, teal, brk, dt, false, false);
    dist += Math.abs(s.vLong) * dt;
    tBrake += dt;
    if (s.speedKmh < 0.5) break;
  }
  console.log(`tutunma ${grip}: 0-100 ${t100.toFixed(1)} sn, fren mesafesi ${dist.toFixed(1)} m (${tBrake.toFixed(1)} sn)`);
}

// Manuel vites testi: 1. viteste kalırsa düşük son hız
{
  const s = createCarState(0, 0, 0, false);
  s.gear = 1;
  s.rpm = teal.idleRpm;
  const acc = input({ throttle: 1 });
  for (let i = 0; i < 120 * 15; i++) stepCar(s, teal, acc, 1 / 120, false, false);
  console.log(`\nManuel 1. vites 15 sn tam gaz: ${s.speedKmh.toFixed(0)} km/s, devir ${s.rpm.toFixed(0)}`);
}
