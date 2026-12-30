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
    id: 'hatch',
    name: 'Şehir Hatchesi',
    desc: 'Dengeli, önden çekiş, kolay kullanım',
    stats: '190 Nm · 0-100 ≈ 7 sn · ~210 km/s',
    model: 'car_hatch.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 1220,
    maxTorque: 190,
    idleRpm: 850,
    peakRpm: 4200,
    redlineRpm: 6800,
    gears: [3.6, 2.15, 1.45, 1.05, 0.82, 0.68],
    reverseRatio: 3.5,
    finalDrive: 4.1,
    efficiency: 0.9,
    wheelRadius: 0.31,
    wheelbase: 2.55,
    cgFront: 1.18,
    cgRear: 1.37,
    track: 1.52,
    inertia: 1900,
    dragArea: 0.68,
    rollingResistance: 0.014,
    grip: 0.95,
    steerMax: 0.58,
    driveBias: 0.6,
    brakeForce: 12500,
  },
  {
    id: 'sport',
    name: 'Spor Coupe',
    desc: 'Arkadan çekiş, drift ve yüksek hız',
    stats: '450 Nm · 0-100 ≈ 5 sn · ~270 km/s',
    model: 'car_sport.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 1360,
    maxTorque: 450,
    idleRpm: 950,
    peakRpm: 5600,
    redlineRpm: 8000,
    gears: [3.3, 2.1, 1.55, 1.2, 0.95, 0.78],
    reverseRatio: 3.1,
    finalDrive: 3.7,
    efficiency: 0.9,
    wheelRadius: 0.34,
    wheelbase: 2.65,
    cgFront: 1.25,
    cgRear: 1.4,
    track: 1.6,
    inertia: 2100,
    dragArea: 0.6,
    rollingResistance: 0.013,
    grip: 1.12,
    steerMax: 0.55,
    driveBias: 0.5,
    brakeForce: 15500,
  },
  {
    id: 'suv',
    name: 'SUV 4x4',
    desc: 'Ağır, dört çeker, yüksek ve sağlam',
    stats: '420 Nm · 0-100 ≈ 8 sn · ~190 km/s',
    model: 'car_suv.glb',
    modelScale: 1,
    modelYaw: 0,
    mass: 2050,
    maxTorque: 420,
    idleRpm: 800,
    peakRpm: 3200,
    redlineRpm: 5500,
    gears: [4.5, 2.7, 1.75, 1.3, 1.0, 0.8],
    reverseRatio: 4.2,
    finalDrive: 3.8,
    efficiency: 0.88,
    wheelRadius: 0.39,
    wheelbase: 2.9,
    cgFront: 1.4,
    cgRear: 1.5,
    track: 1.68,
    inertia: 3300,
    dragArea: 1.05,
    rollingResistance: 0.016,
    grip: 0.9,
    steerMax: 0.55,
    driveBias: 0.9,
    brakeForce: 18500,
  },
];

export function getCar(id: string): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}
