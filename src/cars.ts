export type ShapeId = 'coupe' | 'muscle' | 'suv' | 'sedan' | 'hatch';

export interface Paint {
  id: string;
  name: string;
  hex: string;
  metal: number;
  rough: number;
}

/** Gökkuşağı paleti — tools/bob/gen_models.mjs ile aynı sıra ve renkler. */
export const PAINTS: Paint[] = [
  { id: 'red', name: 'Kırmızı', hex: '#d81e26', metal: 0.6, rough: 0.24 },
  { id: 'orange', name: 'Turuncu', hex: '#ff6a00', metal: 0.55, rough: 0.26 },
  { id: 'yellow', name: 'Sarı', hex: '#f2c200', metal: 0.5, rough: 0.24 },
  { id: 'lime', name: 'Lime Yeşili', hex: '#86d31a', metal: 0.45, rough: 0.26 },
  { id: 'green', name: 'Yeşil', hex: '#11913f', metal: 0.6, rough: 0.24 },
  { id: 'turquoise', name: 'Turkuaz', hex: '#0b8f94', metal: 0.75, rough: 0.22 },
  { id: 'sky', name: 'Gök Mavisi', hex: '#1e9bff', metal: 0.6, rough: 0.22 },
  { id: 'blue', name: 'Mavi', hex: '#1533b5', metal: 0.72, rough: 0.22 },
  { id: 'indigo', name: 'İndigo', hex: '#4a2ea8', metal: 0.7, rough: 0.24 },
  { id: 'purple', name: 'Mor', hex: '#7d2bb8', metal: 0.65, rough: 0.22 },
  { id: 'magenta', name: 'Magenta', hex: '#d61f8c', metal: 0.6, rough: 0.22 },
  { id: 'pink', name: 'Pembe', hex: '#ff5fa2', metal: 0.5, rough: 0.24 },
  { id: 'gold', name: 'Altın', hex: '#c9a227', metal: 0.95, rough: 0.18 },
  { id: 'silver', name: 'Gümüş', hex: '#b9c0c8', metal: 0.95, rough: 0.2 },
  { id: 'white', name: 'Beyaz', hex: '#e8e8e8', metal: 0.25, rough: 0.25 },
  { id: 'black', name: 'Siyah', hex: '#17191d', metal: 0.55, rough: 0.2 },
];

export const SHAPE_NAMES: Record<ShapeId, string> = {
  coupe: 'GT Coupe',
  muscle: 'Spor Coupe',
  suv: 'SUV',
  sedan: 'Sedan',
  hatch: 'Hatchback',
};

export interface CarSpec {
  id: string;
  name: string;
  desc: string;
  klass: string;
  shape: ShapeId;
  paintId: string;
  paintHex: string;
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

export type CarFields = Omit<
  CarSpec,
  'id' | 'name' | 'desc' | 'klass' | 'shape' | 'paintId' | 'paintHex' | 'model' | 'modelScale' | 'modelYaw'
>;

const BASE: Record<ShapeId, CarFields> = {
  coupe: {
    mass: 1680, maxTorque: 440, idleRpm: 900, peakRpm: 4800, redlineRpm: 7600,
    gears: [3.2, 2.05, 1.5, 1.15, 0.92, 0.76], reverseRatio: 3.2, finalDrive: 3.8, efficiency: 0.92,
    wheelRadius: 0.365, wheelbase: 2.9, cgFront: 1.45, cgRear: 1.45, track: 1.71, inertia: 2700,
    dragArea: 0.58, rollingResistance: 0.012, grip: 1.02, steerMax: 0.56, driveBias: 0.78, brakeForce: 17000,
  },
  muscle: {
    mass: 1500, maxTorque: 500, idleRpm: 950, peakRpm: 5200, redlineRpm: 8200,
    gears: [3.3, 2.1, 1.55, 1.2, 0.95, 0.78], reverseRatio: 3.0, finalDrive: 3.7, efficiency: 0.9,
    wheelRadius: 0.35, wheelbase: 2.7, cgFront: 1.3, cgRear: 1.4, track: 1.72, inertia: 2300,
    dragArea: 0.62, rollingResistance: 0.013, grip: 1.12, steerMax: 0.55, driveBias: 0.5, brakeForce: 16500,
  },
  suv: {
    mass: 2150, maxTorque: 520, idleRpm: 800, peakRpm: 3500, redlineRpm: 6000,
    gears: [4.2, 2.55, 1.7, 1.28, 1.0, 0.82], reverseRatio: 3.8, finalDrive: 3.7, efficiency: 0.88,
    wheelRadius: 0.4, wheelbase: 2.93, cgFront: 1.45, cgRear: 1.48, track: 1.74, inertia: 3600,
    dragArea: 1.0, rollingResistance: 0.015, grip: 0.96, steerMax: 0.55, driveBias: 0.92, brakeForce: 20000,
  },
  sedan: {
    mass: 1550, maxTorque: 310, idleRpm: 800, peakRpm: 4300, redlineRpm: 6600,
    gears: [3.5, 2.1, 1.45, 1.05, 0.82, 0.66], reverseRatio: 3.4, finalDrive: 3.6, efficiency: 0.9,
    wheelRadius: 0.345, wheelbase: 2.88, cgFront: 1.43, cgRear: 1.45, track: 1.64, inertia: 2500,
    dragArea: 0.66, rollingResistance: 0.013, grip: 0.98, steerMax: 0.58, driveBias: 0.62, brakeForce: 16000,
  },
  hatch: {
    mass: 1200, maxTorque: 250, idleRpm: 850, peakRpm: 4000, redlineRpm: 6500,
    gears: [3.6, 2.15, 1.5, 1.1, 0.86, 0.7], reverseRatio: 3.5, finalDrive: 4.0, efficiency: 0.91,
    wheelRadius: 0.335, wheelbase: 2.66, cgFront: 1.32, cgRear: 1.34, track: 1.56, inertia: 1850,
    dragArea: 0.64, rollingResistance: 0.013, grip: 1.0, steerMax: 0.6, driveBias: 0.56, brakeForce: 13500,
  },
};

function makeCar(
  id: string,
  name: string,
  desc: string,
  shape: ShapeId,
  paintId: string,
  tune: Partial<CarFields> = {},
): CarSpec {
  const paint = PAINTS.find((p) => p.id === paintId) ?? PAINTS[0];
  return {
    id, name, desc, klass: SHAPE_NAMES[shape], shape, paintId, paintHex: paint.hex,
    model: `car_${shape}_${paintId}.glb`, modelScale: 1, modelYaw: 0,
    ...BASE[shape], ...tune,
  };
}

export const CARS: CarSpec[] = [
  // ——— GT Coupe
  makeCar('teal', 'Teal GT', 'Dengeli elektrikli GT. Dört çeker gibi tutunur.', 'coupe', 'turquoise', { driveBias: 0.9 }),
  makeCar('scarlet', 'Scarlet GT', 'Hızlı ve sert GT. Yüksek devirde coşar.', 'coupe', 'red', { maxTorque: 510, mass: 1600, grip: 1.06, brakeForce: 18000 }),
  makeCar('solar', 'Solar GT', 'Hafif pist GT’si. Keskin ve çevik dönüş.', 'coupe', 'yellow', { mass: 1470, maxTorque: 470, grip: 1.1, steerMax: 0.58, brakeForce: 18500 }),
  makeCar('violet', 'Violet GT', 'Uzun yol grand tourer. Yumuşak ve hızlı.', 'coupe', 'purple', { mass: 1760, maxTorque: 490, dragArea: 0.53, finalDrive: 3.55 }),
  makeCar('midnight', 'Midnight GT', 'Gece için karbon GT. En yüksek son hız.', 'coupe', 'black', { maxTorque: 570, mass: 1600, dragArea: 0.5, finalDrive: 3.45, grip: 1.05, brakeForce: 18500 }),
  // ——— Spor Coupe / Muscle
  makeCar('crimson', 'Crimson GT', 'Arkadan çekiş, alçak ve hızlı spor coupe.', 'muscle', 'red', { maxTorque: 490, grip: 1.15, driveBias: 0.48 }),
  makeCar('tangerine', 'Tangerine V8', 'Gürültülü V8 kas. Lastikleri yakar.', 'muscle', 'orange', { maxTorque: 620, mass: 1660, grip: 1.02, driveBias: 0.42, brakeForce: 17500 }),
  makeCar('emerald', 'Emerald V8', 'Yeşil canavar. Güçlü çekiş, güçlü fren.', 'muscle', 'green', { maxTorque: 550, grip: 1.1, brakeForce: 19000 }),
  makeCar('electric', 'Electric Blue', 'Mavi coupe. Dengeli sokak sporcusu.', 'muscle', 'sky', { maxTorque: 470, mass: 1480, grip: 1.15 }),
  makeCar('rose', 'Rose GT', 'Pembe coupe. Hafif ve çevik.', 'muscle', 'pink', { maxTorque: 430, mass: 1370, steerMax: 0.58, grip: 1.12 }),
  makeCar('golden', 'Golden V8', 'Altın kaplama show coupe. Her yerde dikkat çeker.', 'muscle', 'gold', { maxTorque: 590, mass: 1600, grip: 1.05, brakeForce: 17800 }),
  // ——— SUV
  makeCar('pearl', 'Pearl SUV', 'İnci beyazı, dört çeker, yüksek ve güçlü SUV.', 'suv', 'white'),
  makeCar('sapphire', 'Sapphire SUV', 'Mavi aile SUV’u. Yumuşak süspansiyon, geniş iç hacim.', 'suv', 'blue', { mass: 2220, grip: 0.94, brakeForce: 20500 }),
  makeCar('lime', 'Lime SUV', 'Genç crossover. Hafif ve seri.', 'suv', 'lime', { mass: 1820, maxTorque: 450, grip: 1.0, dragArea: 0.9, brakeForce: 19000 }),
  makeCar('bronze', 'Bronze SUV', 'Lüks bronz SUV. Güçlü ve konforlu.', 'suv', 'gold', { maxTorque: 590, mass: 2300, brakeForce: 21000 }),
  makeCar('graphite', 'Graphite SUV', 'Spor SUV. Sert süspansiyon, hızlı.', 'suv', 'silver', { maxTorque: 570, mass: 2040, grip: 1.03, dragArea: 0.92, brakeForce: 20500 }),
  // ——— Sedan
  makeCar('indigo', 'Indigo Sedan', 'Makam sedanı. Sessiz ve konforlu.', 'sedan', 'indigo', { maxTorque: 285, mass: 1620, grip: 0.96 }),
  makeCar('silver', 'Silver Sedan', 'Filo sedanı. Ekonomik ve dayanıklı.', 'sedan', 'silver', { maxTorque: 260, mass: 1500, dragArea: 0.62 }),
  makeCar('magenta', 'Magenta Sedan', 'Sportif sedan. 0-100’de sürpriz yapar.', 'sedan', 'magenta', { maxTorque: 410, grip: 1.04, driveBias: 0.7, brakeForce: 17800, finalDrive: 3.85 }),
  makeCar('onyx', 'Onyx Sedan', 'Siyah sedan. Şehirde her yere gider.', 'sedan', 'black', { maxTorque: 295, mass: 1560, steerMax: 0.6 }),
  makeCar('aqua', 'Aqua Sedan', 'Turkuaz sedan. Dengeli ve rahat.', 'sedan', 'turquoise', { maxTorque: 335, mass: 1520, grip: 1.0 }),
  makeCar('sunset', 'Sunset Sedan', 'Turuncu sedan. Güçlü motor, yumuşak sürüş.', 'sedan', 'orange', { maxTorque: 365, mass: 1580, brakeForce: 17200 }),
  // ——— Hatchback
  makeCar('mint', 'Mint Hatch', 'Yeşil hatchback. Şehir içi çevik.', 'hatch', 'lime', { maxTorque: 235, mass: 1150, steerMax: 0.62 }),
  makeCar('cherry', 'Cherry Hatch', 'Kiraz kırmızısı sıcak hatch. Seri.', 'hatch', 'red', { maxTorque: 305, mass: 1220, grip: 1.04, finalDrive: 4.2, brakeForce: 14500 }),
  makeCar('sunburst', 'Sunburst Hatch', 'Sarı hatch. Hafif ve neşeli.', 'hatch', 'yellow', { maxTorque: 245, mass: 1120, grip: 1.02 }),
  makeCar('plum', 'Plum Hatch', 'Mor elektrikli hatch. Anında tork.', 'hatch', 'purple', { maxTorque: 330, mass: 1250, driveBias: 0.7, gears: [3.3, 2.0, 1.4, 1.02, 0.8, 0.66], finalDrive: 3.9 }),
  makeCar('arctic', 'Arctic Hatch', 'Beyaz hatch. Dengeli ve tutarlı.', 'hatch', 'white', { maxTorque: 225, mass: 1210, grip: 1.06 }),
];

export function getCar(id: string): CarSpec {
  return CARS.find((c) => c.id === id) ?? CARS[0];
}

export function getPaint(id: string): Paint {
  return PAINTS.find((p) => p.id === id) ?? PAINTS[0];
}

/** Seçili araca yeni boya uygular (model dosyası şekil + renkten oluşur). */
export function withPaint(spec: CarSpec, paintId: string): CarSpec {
  const paint = getPaint(paintId);
  return { ...spec, paintId: paint.id, paintHex: paint.hex, model: `car_${spec.shape}_${paint.id}.glb` };
}
