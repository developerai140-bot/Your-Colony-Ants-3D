export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high';

export type ZoneId = 'garage' | 'car_market' | 'electronics' | 'real_estate' | 'hq';

export type CarBodyType =
  | 'hatchback'
  | 'sedan'
  | 'coupe'
  | 'suv'
  | 'executive'
  | 'retro'
  | 'supercar';

export type DamagePartId = 'body' | 'engine' | 'suspension' | 'interior';

export interface DamagePart {
  id: DamagePartId;
  label: string;
  severity: number; // 0 (mint) .. 1 (destroyed)
  inspected: boolean;
  defectNote: string;
}

export interface CarTuning {
  color: string;
  finish: 'gloss' | 'metallic' | 'matte';
  rimStyle: 'stock' | 'sport' | 'gold' | 'dark';
  spoiler: boolean;
  tint: boolean;
  lowered: boolean;
  engineStage: number; // 0..3
  brakeStage: number; // 0..3
  cleanliness: number; // 0..100
}

export interface CarListing {
  id: string;
  modelId: string;
  name: string;
  brand: string;
  year: number;
  mileageKm: number;
  bodyType: CarBodyType;
  baseMarketPrice: number;
  askPrice: number;
  sellerMood: number; // 0..100 patience
  sellerPersonality: 'calm' | 'strict' | 'urgent';
  damages: DamagePart[];
  tuning: CarTuning;
  inspectLevelDone: number; // 0..4
  stallIndex?: number;
  owned?: boolean;
  purchasePrice?: number;
  listedForSale?: boolean;
  expectedBuyerPrice?: number;
  isHotDeal?: boolean;
}

export type ItemCategory = 'gadget' | 'pc_part' | 'property';

export interface ItemDefect {
  id: string;
  label: string;
  severity: number; // 0.1..0.45
  inspected: boolean;
}

export interface FlippableItem {
  id: string;
  templateId: string;
  name: string;
  category: ItemCategory;
  description: string;
  baseMarketPrice: number;
  askPrice: number;
  condition: number; // 0..100
  defects: ItemDefect[];
  inspected: boolean;
  sellerMood: number;
  sellerPersonality: 'calm' | 'strict' | 'urgent';
  owned?: boolean;
  purchasePrice?: number;
  dailyRent?: number; // for properties
  renovated?: boolean;
  listedForSale?: boolean;
  isHotDeal?: boolean;
}

export type SkillId = 'appraisal' | 'diagnost' | 'charisma' | 'mechanic' | 'analyst';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  shortDesc: string;
  maxLevel: number;
  costs: number[]; // skill point cost per level
  xpHint: string;
  levelBenefits: string[];
}

export type StaffRoleId = 'mechanic' | 'appraiser' | 'salesperson' | 'scout';

export interface StaffDefinition {
  id: StaffRoleId;
  name: string;
  salaryPerDay: number;
  hireCost: number;
  description: string;
  bonusLabel: string;
}

export interface HiredStaff {
  id: string;
  roleId: StaffRoleId;
  name: string;
  hiredDay: number;
}

export type BusinessId =
  | 'car_wash'
  | 'detailing'
  | 'pawnshop'
  | 'service'
  | 'showroom'
  | 'it_lab';

export interface BusinessDefinition {
  id: BusinessId;
  name: string;
  description: string;
  basePrice: number;
  baseIncomePerDay: number;
  maxLevel: number;
  bonusText: string;
}

export interface OwnedBusiness {
  id: BusinessId;
  level: number;
}

export interface HaggleState {
  mode: 'buy' | 'sell';
  assetKind: 'car' | 'item';
  assetId: string;
  assetName: string;
  baseTargetPrice: number;
  currentOffer: number;
  counterOffer: number;
  mood: number; // 0..100
  rounds: number;
  maxRounds: number;
  status: 'active' | 'accepted' | 'rejected';
  lastReply: string;
  minAcceptPrice: number;
  maxAcceptPrice: number;
  usedDefectArgument: boolean;
  usedCashArgument: boolean;
  usedCharmArgument: boolean;
}

export interface MarketTrend {
  category: 'car' | 'gadget' | 'pc_part' | 'property';
  label: string;
  multiplier: number; // e.g. 0.90..1.25
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  mobileControls: 'auto' | 'on' | 'off';
  muted: boolean;
  cameraPreset: 'chase' | 'far' | 'hood';
}

export interface GameSaveData {
  version: number;
  cash: number;
  day: number;
  xp: number;
  level: number;
  skillPoints: number;
  skills: Record<SkillId, number>;
  dealsCompleted: number;
  totalProfit: number;
  bestNetWorth: number;
  ownedCars: CarListing[];
  activeCarId: string;
  ownedItems: FlippableItem[];
  marketCars: CarListing[];
  marketItems: FlippableItem[];
  staff: HiredStaff[];
  businesses: OwnedBusiness[];
  trends: MarketTrend[];
  settings: GameSettings;
  lastSavedAt: number;
}

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = +Z? Let's define forward = (sin(h), cos(h))
  vx: number;
  vz: number;
  speed: number; // signed forward speed m/s
  lateralSpeed: number;
  steerAngle: number; // current front wheel angle (radians)
  pitch: number; // forward/back body pitch (radians)
  roll: number; // left/right body roll (radians)
  pitchVel: number;
  rollVel: number;
  bounceY: number;
  bounceVel: number;
  wheelSpin: number;
  rpm: number; // 800..7500
  gear: number; // -1 (R), 1..6
  drifting: boolean;
  handbraking: boolean;
  grounded: boolean;
  impactIntensity: number; // transient 0..1 for audio/camera shake
  throttleInput: number;
}

export interface WorldZone {
  id: ZoneId;
  name: string;
  shortLabel: string;
  x: number;
  z: number;
  radius: number;
  color: string;
  keyHint: string;
}

export interface HudSnapshot {
  speedKmh: number;
  gear: number;
  rpm: number;
  drifting: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  nearbyZone: WorldZone | null;
  nearbyCarId: string | null;
  fps: number;
  isSoftwareGl: boolean;
  dayProgress: number; // 0..1
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'warn' | 'info' | 'error';
}
