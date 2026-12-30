export interface CarSpec {
  id: string;
  name: string;
  desc: string;
  stats: string;
  model: string;
  modelScale: number;
  /** Modelin burun yönünü düzeltmek için ek yaw açısı (radyan). */
  modelYaw: number;
  mass: number;
  maxTorque: number;
  idleRpm: number;
  peakRpm: number;
  redlineRpm: number;
  gears: number[];
  reverseRatio: number;
  finalDrive: number;
  efficiency: number;
  wheelRadius: number;
  wheelbase: number;
  cgFront: number;
  cgRear: number;
  track: number;
  inertia: number;
  dragArea: number;
  rollingResistance: number;
  grip: number;
  steerMax: number;
  driveBias: number;
  brakeForce: number;
}

export const CARS: CarSpec[] = [
  {
    id: 'teal',
    name: 'Teal GT',
    desc: 'Turkuaz elektrikli GT — dengeli, dört çeker gibi tutunan',
    stats: '420 Nm · 0-100 ≈ 5 sn · ~250 km/s',
    model: 'car_teal.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 1780,
    maxTorque: 420,
    idleRpm: 900,
    peakRpm: 4500,
    redlineRpm: 7500,
    gears: [3.2, 2.05, 1.5, 1.15, 0.92, 0.76],
    reverseRatio: 3.2,
    finalDrive: 3.8,
    efficiency: 0.92,
    wheelRadius: 0.365,
    wheelbase: 2.9,
    cgFront: 1.45,
    cgRear: 1.45,
    track: 1.71,
    inertia: 2700,
    dragArea: 0.58,
    rollingResistance: 0.012,
    grip: 1.02,
    steerMax: 0.56,
    driveBias: 0.78,
    brakeForce: 17000,
  },
  {
    id: 'crimson',
    name: 'Crimson GT',
    desc: 'Arkadan çekiş, alçak ve hızlı spor coupe',
    stats: '480 Nm · 0-100 ≈ 4.8 sn · ~290 km/s',
    model: 'car_crimson.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 1420,
    maxTorque: 480,
    idleRpm: 950,
    peakRpm: 5800,
    redlineRpm: 8400,
    gears: [3.3, 2.1, 1.55, 1.2, 0.95, 0.78],
    reverseRatio: 3.0,
    finalDrive: 3.7,
    efficiency: 0.9,
    wheelRadius: 0.35,
    wheelbase: 2.7,
    cgFront: 1.3,
    cgRear: 1.4,
    track: 1.72,
    inertia: 2300,
    dragArea: 0.62,
    rollingResistance: 0.013,
    grip: 1.15,
    steerMax: 0.55,
    driveBias: 0.48,
    brakeForce: 16500,
  },
  {
    id: 'pearl',
    name: 'Pearl SUV',
    desc: 'İnci beyazı, dört çeker, yüksek ve güçlü SUV',
    stats: '520 Nm · 0-100 ≈ 5.5 sn · ~230 km/s',
    model: 'car_pearl.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 2150,
    maxTorque: 520,
    idleRpm: 800,
    peakRpm: 3500,
    redlineRpm: 6000,
    gears: [4.2, 2.55, 1.7, 1.28, 1.0, 0.82],
    reverseRatio: 3.8,
    finalDrive: 3.7,
    efficiency: 0.88,
    wheelRadius: 0.4,
    wheelbase: 2.93,
    cgFront: 1.45,
    cgRear: 1.48,
    track: 1.74,
    inertia: 3600,
    dragArea: 1.0,
    rollingResistance: 0.015,
    grip: 0.96,
    steerMax: 0.55,
    driveBias: 0.92,
    brakeForce: 20000,
  },
];

export function getCar(id: string): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
