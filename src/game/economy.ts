import {
  BUSINESS_DEFS,
  CAR_MODELS,
  DAMAGE_NOTES,
  DAMAGE_PART_META,
  ITEM_TEMPLATES,
  SKILLS,
  STAFF_DEFS,
  STAFF_NAMES,
} from './catalog';
import {
  CarListing,
  DamagePart,
  DamagePartId,
  FlippableItem,
  GameSaveData,
  HaggleState,
  ItemDefect,
  MarketTrend,
  SkillId,
} from './types';

export const SAVE_KEY = 'perekup3d_save_v1';

// Seeded-friendly helper using supplied rng (defaults to Math.random)
export type RngFn = () => number;

function pick<T>(arr: T[], rng: RngFn): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function makeId(prefix: string, rng: RngFn): string {
  return `${prefix}_${Math.floor(rng() * 1e9).toString(36)}`;
}

export function formatRub(value: number): string {
  const rounded = Math.round(value);
  return `${rounded.toLocaleString('ru-RU')} ₽`;
}

export function formatCompactRub(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)} млн ₽`;
  if (abs >= 10_000) return `${sign}${Math.round(abs / 1000)} тыс ₽`;
  return `${sign}${Math.round(abs).toLocaleString('ru-RU')} ₽`;
}

/**
 * Computes exact value loss in rubles caused by each damage zone of a car.
 */
export function getCarDamageBreakdown(car: CarListing): {
  parts: { id: DamagePartId; label: string; severity: number; lossRub: number; repairCost: number; inspected: boolean; note: string }[];
  totalLossRub: number;
  totalRepairCost: number;
} {
  const parts = car.damages.map((d) => {
    const meta = DAMAGE_PART_META[d.id];
    const lossRub = Math.round(car.baseMarketPrice * d.severity * meta.weight * 0.72);
    // Repairing restores value and costs less than the buyer penalty so flipping is profitable
    const repairCost = Math.round(lossRub * 0.56);
    return {
      id: d.id,
      label: d.label,
      severity: d.severity,
      lossRub,
      repairCost,
      inspected: d.inspected,
      note: d.defectNote,
    };
  });
  const totalLossRub = parts.reduce((s, p) => s + p.lossRub, 0);
  const totalRepairCost = parts.reduce((s, p) => s + p.repairCost, 0);
  return { parts, totalLossRub, totalRepairCost };
}

export function getCarTuningBonus(car: CarListing): number {
  const t = car.tuning;
  let bonus = 0;
  bonus += t.engineStage * car.baseMarketPrice * 0.065;
  bonus += t.brakeStage * car.baseMarketPrice * 0.035;
  if (t.spoiler) bonus += car.baseMarketPrice * 0.025;
  if (t.tint) bonus += car.baseMarketPrice * 0.015;
  if (t.lowered) bonus += car.baseMarketPrice * 0.018;
  if (t.rimStyle === 'sport') bonus += car.baseMarketPrice * 0.025;
  if (t.rimStyle === 'gold') bonus += car.baseMarketPrice * 0.035;
  if (t.rimStyle === 'dark') bonus += car.baseMarketPrice * 0.022;
  if (t.finish === 'metallic') bonus += car.baseMarketPrice * 0.02;
  if (t.finish === 'matte') bonus += car.baseMarketPrice * 0.028;
  // Cleanliness bonus up to +5% when sparkling clean, penalty down to -4% when filthy
  bonus += ((t.cleanliness - 50) / 50) * car.baseMarketPrice * 0.045;
  return Math.round(bonus);
}

export function getCarTrueValue(car: CarListing, trends?: MarketTrend[]): number {
  const { totalLossRub } = getCarDamageBreakdown(car);
  const tuningBonus = getCarTuningBonus(car);
  const trendMult = trends?.find((tr) => tr.category === 'car')?.multiplier ?? 1;
  const raw = (car.baseMarketPrice - totalLossRub + tuningBonus) * trendMult;
  return Math.max(Math.round(car.baseMarketPrice * 0.25), Math.round(raw));
}

export function getItemDamagePenalty(item: FlippableItem): number {
  const totalSeverity = item.defects.reduce((s, d) => s + d.severity, 0);
  const clamped = Math.min(0.62, totalSeverity);
  return Math.round(item.baseMarketPrice * clamped * 0.72);
}

export function getItemRepairCost(item: FlippableItem, mechanicLevel = 0, hasService = false): number {
  const penalty = getItemDamagePenalty(item);
  const discount = Math.min(0.5, mechanicLevel * 0.12 + (hasService ? 0.12 : 0));
  return Math.round(penalty * 0.52 * (1 - discount));
}

export function getItemTrueValue(item: FlippableItem, trends?: MarketTrend[]): number {
  const penalty = getItemDamagePenalty(item);
  const trendMult = trends?.find((tr) => tr.category === item.category)?.multiplier ?? 1;
  const renoBonus = item.renovated ? item.baseMarketPrice * 0.16 : 0;
  return Math.max(
    Math.round(item.baseMarketPrice * 0.35),
    Math.round((item.baseMarketPrice - penalty + renoBonus) * trendMult),
  );
}

/**
 * Returns the displayed estimated price range depending on Appraisal skill + Appraiser staff.
 * Level 0: ±24%, Level 1: ±12%, Level 2: ±4%, Level >=3: exact price!
 */
export function getPriceEstimateRange(
  trueValue: number,
  appraisalLevel: number,
  appraiserCount: number,
  seedId: string,
): { min: number; max: number; exact: boolean; errorPct: number } {
  const effLevel = Math.min(3, appraisalLevel + (appraiserCount > 0 ? 1 : 0));
  const errorMap = [0.24, 0.12, 0.04, 0];
  const errorPct = errorMap[effLevel];
  if (errorPct === 0) {
    return { min: trueValue, max: trueValue, exact: true, errorPct: 0 };
  }
  // Deterministic slight offset based on id so the range doesn't jitter on re-render
  let hash = 0;
  for (let i = 0; i < seedId.length; i++) hash = (hash * 31 + seedId.charCodeAt(i)) % 997;
  const skew = ((hash / 997) - 0.5) * errorPct * 0.6;
  const center = trueValue * (1 + skew);
  return {
    min: Math.round((center * (1 - errorPct)) / 1000) * 1000,
    max: Math.round((center * (1 + errorPct)) / 1000) * 1000,
    exact: false,
    errorPct,
  };
}

export function getRepairCostDiscount(save: GameSaveData): number {
  const mechSkill = save.skills.mechanic ?? 0;
  const mechDiscount = [0, 0.15, 0.28, 0.4][mechSkill] ?? 0;
  const hasService = save.businesses.some((b) => b.id === 'service');
  const hasMechStaff = save.staff.some((s) => s.roleId === 'mechanic');
  return Math.min(0.62, mechDiscount + (hasService ? 0.12 : 0) + (hasMechStaff ? 0.08 : 0));
}

export function getSellPriceBonus(save: GameSaveData, kind: 'car' | 'gadget' | 'pc_part' | 'property'): number {
  let bonus = 0;
  if (save.skills.charisma >= 3) bonus += 0.12;
  if (save.skills.mechanic >= 3 && kind === 'car') bonus += 0.08;
  const salesCount = save.staff.filter((s) => s.roleId === 'salesperson').length;
  bonus += Math.min(0.18, salesCount * 0.08);
  if (kind === 'car') {
    if (save.businesses.some((b) => b.id === 'showroom')) bonus += 0.15;
    if (save.businesses.some((b) => b.id === 'detailing')) bonus += 0.1;
  }
  if ((kind === 'gadget' || kind === 'pc_part') && save.businesses.some((b) => b.id === 'pawnshop')) {
    bonus += 0.08;
  }
  if (kind === 'pc_part' && save.businesses.some((b) => b.id === 'it_lab')) {
    bonus += 0.12;
  }
  const trend = save.trends.find((t) => t.category === kind);
  if (trend && trend.multiplier > 1.05 && save.skills.analyst >= 2) {
    bonus += save.skills.analyst >= 3 ? 0.12 : 0.06;
  }
  return bonus;
}

export function getXpForNextLevel(level: number): number {
  return Math.round(120 + (level - 1) * 95);
}

export function applyXp(save: GameSaveData, gain: number): { leveledUp: boolean; newLevel: number } {
  save.xp += gain;
  let leveledUp = false;
  while (save.xp >= getXpForNextLevel(save.level)) {
    save.xp -= getXpForNextLevel(save.level);
    save.level += 1;
    save.skillPoints += 1;
    leveledUp = true;
  }
  return { leveledUp, newLevel: save.level };
}

export function getInspectionCost(basePrice: number, diagnostLevel: number): number {
  const base = Math.max(2500, Math.min(35000, Math.round(basePrice * 0.01)));
  return diagnostLevel >= 3 ? Math.round(base * 0.5) : base;
}

/**
 * Generates a fresh market car with realistic mileage, damages, and asking price.
 */
export function generateCarListing(
  rng: RngFn = Math.random,
  tierCap = 1,
  isHotDeal = false,
  stallIndex?: number,
): CarListing {
  const maxIdx = Math.min(CAR_MODELS.length - 1, Math.max(2, Math.floor(tierCap)));
  const model = CAR_MODELS[Math.floor(rng() * (maxIdx + 1))];
  const year = model.yearRange[0] + Math.floor(rng() * (model.yearRange[1] - model.yearRange[0] + 1));
  const ageFactor = 0.85 + ((year - model.yearRange[0]) / Math.max(1, model.yearRange[1] - model.yearRange[0])) * 0.25;
  const mileageKm = Math.round((15000 + rng() * 145000) / 1000) * 1000;
  const baseMarketPrice = Math.round((model.basePrice * ageFactor) / 5000) * 5000;

  const partIds: DamagePartId[] = ['body', 'engine', 'suspension', 'interior'];
  const damages: DamagePart[] = partIds.map((id) => {
    const hasIssue = rng() < 0.68;
    const severity = hasIssue ? Math.round((0.12 + rng() * 0.65) * 100) / 100 : 0;
    const notes = DAMAGE_NOTES[id];
    return {
      id,
      label: DAMAGE_PART_META[id].label,
      severity,
      inspected: false,
      defectNote: severity > 0.05 ? pick(notes, rng) : 'Без замечаний',
    };
  });

  const color = pick(model.colors, rng);
  const car: CarListing = {
    id: makeId('car', rng),
    modelId: model.modelId,
    name: model.name,
    brand: model.brand,
    year,
    mileageKm,
    bodyType: model.bodyType,
    baseMarketPrice,
    askPrice: baseMarketPrice,
    sellerMood: 65 + Math.round(rng() * 30),
    sellerPersonality: pick(['calm', 'strict', 'urgent'], rng),
    damages,
    tuning: {
      color,
      finish: rng() < 0.35 ? 'metallic' : 'gloss',
      rimStyle: 'stock',
      spoiler: model.bodyType === 'supercar' || (model.bodyType === 'coupe' && rng() < 0.5),
      tint: rng() < 0.3,
      lowered: false,
      engineStage: 0,
      brakeStage: 0,
      cleanliness: 35 + Math.round(rng() * 55),
    },
    inspectLevelDone: 0,
    stallIndex,
    isHotDeal,
  };

  const trueValue = getCarTrueValue(car);
  // Hot deals are priced noticeably under market; regular cars sit slightly above or around market to reward haggling
  const priceMult = isHotDeal ? 0.72 + rng() * 0.1 : 0.96 + rng() * 0.2;
  car.askPrice = Math.max(85_000, Math.round((trueValue * priceMult) / 5000) * 5000);
  return car;
}

export function generateItemListing(
  rng: RngFn = Math.random,
  categoryFilter?: 'gadget' | 'pc_part' | 'property',
  isHotDeal = false,
): FlippableItem {
  const pool = categoryFilter
    ? ITEM_TEMPLATES.filter((t) => t.category === categoryFilter)
    : ITEM_TEMPLATES;
  const tpl = pick(pool, rng);
  const defectCount = rng() < 0.3 ? 0 : rng() < 0.75 ? 1 : 2;
  const shuffled = [...tpl.possibleDefects].sort(() => rng() - 0.5);
  const defects: ItemDefect[] = shuffled.slice(0, defectCount).map((label, i) => ({
    id: `def_${i}_${Math.floor(rng() * 999)}`,
    label,
    severity: Math.round((0.12 + rng() * 0.25) * 100) / 100,
    inspected: false,
  }));
  const condition = Math.max(35, Math.round(100 - defects.reduce((s, d) => s + d.severity * 95, 0)));
  const item: FlippableItem = {
    id: makeId('itm', rng),
    templateId: tpl.templateId,
    name: tpl.name,
    category: tpl.category,
    description: tpl.description,
    baseMarketPrice: tpl.basePrice,
    askPrice: tpl.basePrice,
    condition,
    defects,
    inspected: false,
    sellerMood: 65 + Math.round(rng() * 25),
    sellerPersonality: pick(['calm', 'strict', 'urgent'], rng),
    dailyRent: tpl.dailyRent,
    isHotDeal,
  };
  const trueVal = getItemTrueValue(item);
  const mult = isHotDeal ? 0.7 + rng() * 0.12 : 0.94 + rng() * 0.22;
  item.askPrice = Math.max(5000, Math.round((trueVal * mult) / 1000) * 1000);
  return item;
}

export function generateMarketTrends(rng: RngFn = Math.random): MarketTrend[] {
  const defs: { category: MarketTrend['category']; label: string }[] = [
    { category: 'car', label: 'Автомобили' },
    { category: 'gadget', label: 'Гаджеты' },
    { category: 'pc_part', label: 'Комплектующие ПК' },
    { category: 'property', label: 'Недвижимость' },
  ];
  return defs.map((d) => ({
    ...d,
    multiplier: Math.round((0.92 + rng() * 0.3) * 100) / 100,
  }));
}

export function createInitialSave(rng: RngFn = Math.random): GameSaveData {
  // Give the player a solid starter car (ВАЗ Веста Спорт) and starter cash so they can drive and flip right away
  const starterCar: CarListing = {
    id: 'starter_car_1',
    modelId: 'lada_nova',
    name: 'Веста Спорт',
    brand: 'ВАЗ',
    year: 2021,
    mileageKm: 54000,
    bodyType: 'sedan',
    baseMarketPrice: 880_000,
    askPrice: 820_000,
    purchasePrice: 760_000,
    owned: true,
    sellerMood: 100,
    sellerPersonality: 'calm',
    damages: [
      { id: 'body', label: DAMAGE_PART_META.body.label, severity: 0.12, inspected: true, defectNote: 'Небольшой скол на крыле' },
      { id: 'engine', label: DAMAGE_PART_META.engine.label, severity: 0, inspected: true, defectNote: 'Без замечаний' },
      { id: 'suspension', label: DAMAGE_PART_META.suspension.label, severity: 0.1, inspected: true, defectNote: 'Лёгкий износ колодок' },
      { id: 'interior', label: DAMAGE_PART_META.interior.label, severity: 0, inspected: true, defectNote: 'Чистый салон' },
    ],
    tuning: {
      color: '#f59e0b',
      finish: 'metallic',
      rimStyle: 'sport',
      spoiler: true,
      tint: true,
      lowered: false,
      engineStage: 0,
      brakeStage: 0,
      cleanliness: 82,
    },
    inspectLevelDone: 4,
  };

  const marketCars: CarListing[] = [
    generateCarListing(rng, 2, true, 0),
    generateCarListing(rng, 3, false, 1),
    generateCarListing(rng, 4, false, 2),
    generateCarListing(rng, 5, false, 3),
    generateCarListing(rng, 6, false, 4),
    generateCarListing(rng, 6, true, 5),
  ];

  const marketItems: FlippableItem[] = [
    generateItemListing(rng, 'gadget', true),
    generateItemListing(rng, 'gadget', false),
    generateItemListing(rng, 'pc_part', true),
    generateItemListing(rng, 'pc_part', false),
    generateItemListing(rng, 'pc_part', false),
    generateItemListing(rng, 'property', false),
    generateItemListing(rng, 'property', true),
    generateItemListing(rng, 'property', false),
  ];

  return {
    version: 1,
    cash: 1_250_000,
    day: 1,
    xp: 0,
    level: 1,
    skillPoints: 1, // Let player experience skill upgrades early
    skills: {
      appraisal: 0,
      diagnost: 0,
      charisma: 0,
      mechanic: 0,
      analyst: 0,
    },
    dealsCompleted: 0,
    totalProfit: 0,
    bestNetWorth: 2_050_000,
    ownedCars: [starterCar],
    activeCarId: starterCar.id,
    ownedItems: [],
    marketCars,
    marketItems,
    staff: [],
    businesses: [],
    trends: generateMarketTrends(rng),
    settings: {
      graphicsQuality: 'auto',
      mobileControls: 'auto',
      muted: false,
      cameraPreset: 'chase',
    },
    lastSavedAt: Date.now(),
  };
}

/**
 * Starts a negotiation (buy from market or sell owned item/car).
 */
export function createHaggleSession(
  mode: 'buy' | 'sell',
  assetKind: 'car' | 'item',
  assetId: string,
  assetName: string,
  baseAskOrTruePrice: number,
  personality: 'calm' | 'strict' | 'urgent',
  charismaLevel: number,
  sellBonus = 0,
): HaggleState {
  const charismaDiscount = [0, 0.04, 0.08, 0.12][charismaLevel] ?? 0;
  const moodBonus = [0, 12, 24, 38][charismaLevel] ?? 0;
  const persFlex = personality === 'urgent' ? 0.16 : personality === 'calm' ? 0.11 : 0.06;

  if (mode === 'buy') {
    const minAcceptPrice = Math.max(
      1000,
      Math.round((baseAskOrTruePrice * (1 - persFlex - charismaDiscount)) / 1000) * 1000,
    );
    return {
      mode,
      assetKind,
      assetId,
      assetName,
      baseTargetPrice: baseAskOrTruePrice,
      currentOffer: Math.round((baseAskOrTruePrice * 0.85) / 1000) * 1000,
      counterOffer: baseAskOrTruePrice,
      mood: Math.min(100, (personality === 'urgent' ? 88 : personality === 'calm' ? 76 : 64) + moodBonus),
      rounds: 0,
      maxRounds: 4 + (charismaLevel >= 2 ? 1 : 0),
      status: 'active',
      lastReply:
        personality === 'urgent'
          ? 'Нужны деньги срочно, готов уступить при быстром торге.'
          : personality === 'strict'
            ? 'Цена адекватная, сильно падать не буду.'
            : 'Здравствуйте! Готов пообщаться по цене, предлагайте.',
      minAcceptPrice,
      maxAcceptPrice: baseAskOrTruePrice,
      usedDefectArgument: false,
      usedCashArgument: false,
      usedCharmArgument: false,
    };
  } else {
    const target = Math.round((baseAskOrTruePrice * (1 + sellBonus)) / 1000) * 1000;
    const maxAcceptPrice = Math.round((target * (1 + persFlex + charismaDiscount)) / 1000) * 1000;
    const openingBuyer = Math.round((target * (0.86 + (personality === 'urgent' ? 0.05 : 0))) / 1000) * 1000;
    return {
      mode,
      assetKind,
      assetId,
      assetName,
      baseTargetPrice: target,
      currentOffer: Math.round((target * 1.06) / 1000) * 1000,
      counterOffer: openingBuyer,
      mood: Math.min(100, 72 + moodBonus),
      rounds: 0,
      maxRounds: 4 + (charismaLevel >= 2 ? 1 : 0),
      status: 'active',
      lastReply: `Заберу прямо сейчас за ${formatRub(openingBuyer)}. Как вам?`,
      minAcceptPrice: openingBuyer,
      maxAcceptPrice,
      usedDefectArgument: false,
      usedCashArgument: false,
      usedCharmArgument: false,
    };
  }
}

export function stepHaggleOffer(
  state: HaggleState,
  offer: number,
  tactic: 'offer' | 'defects' | 'cash' | 'charm' = 'offer',
  knownDamageLoss = 0,
): HaggleState {
  if (state.status !== 'active') return state;
  const next: HaggleState = { ...state, rounds: state.rounds + 1, currentOffer: Math.round(offer) };

  if (tactic === 'defects' && !state.usedDefectArgument) {
    next.usedDefectArgument = true;
    const drop = Math.max(Math.round(state.baseTargetPrice * 0.04), Math.round(knownDamageLoss * 0.55));
    if (state.mode === 'buy') {
      next.minAcceptPrice = Math.max(Math.round(state.baseTargetPrice * 0.55), next.minAcceptPrice - drop);
      next.counterOffer = Math.max(next.minAcceptPrice, Math.round((next.counterOffer - drop * 0.85) / 1000) * 1000);
      next.mood = Math.max(25, next.mood - 6);
      next.lastReply = `Ладно, по дефектам вы правы — скину до ${formatRub(next.counterOffer)}.`;
    } else {
      next.lastReply = 'Этот аргумент работает только при покупке.';
    }
    return next;
  }

  if (tactic === 'cash' && !state.usedCashArgument) {
    next.usedCashArgument = true;
    next.mood = Math.min(100, next.mood + 10);
    if (state.mode === 'buy') {
      const drop = Math.round(state.baseTargetPrice * 0.05);
      next.minAcceptPrice = Math.max(Math.round(state.baseTargetPrice * 0.55), next.minAcceptPrice - drop);
      next.counterOffer = Math.max(next.minAcceptPrice, Math.round((next.counterOffer - drop) / 1000) * 1000);
      next.lastReply = `Наличка здесь и сейчас? Уговор: ${formatRub(next.counterOffer)}!`;
    } else {
      const bump = Math.round(state.baseTargetPrice * 0.05);
      next.maxAcceptPrice += bump;
      next.counterOffer = Math.min(next.maxAcceptPrice, Math.round((next.counterOffer + bump) / 1000) * 1000);
      next.lastReply = `Хорошо, за быструю сделку подниму до ${formatRub(next.counterOffer)}.`;
    }
    return next;
  }

  if (tactic === 'charm' && !state.usedCharmArgument) {
    next.usedCharmArgument = true;
    next.mood = Math.min(100, next.mood + 18);
    if (state.mode === 'buy') {
      const drop = Math.round(state.baseTargetPrice * 0.035);
      next.minAcceptPrice = Math.max(Math.round(state.baseTargetPrice * 0.55), next.minAcceptPrice - drop);
      next.counterOffer = Math.max(next.minAcceptPrice, Math.round((next.counterOffer - drop) / 1000) * 1000);
      next.lastReply = `Приятно с вами общаться. Крайняя цена — ${formatRub(next.counterOffer)}.`;
    } else {
      const bump = Math.round(state.baseTargetPrice * 0.045);
      next.maxAcceptPrice += bump;
      next.counterOffer = Math.min(next.maxAcceptPrice, Math.round((next.counterOffer + bump) / 1000) * 1000);
      next.lastReply = `Вижу, техника/авто ухоженные. Готов дать ${formatRub(next.counterOffer)}.`;
    }
    return next;
  }

  if (state.mode === 'buy') {
    if (offer >= next.minAcceptPrice) {
      next.status = 'accepted';
      next.counterOffer = Math.min(offer, next.counterOffer);
      next.lastReply = `По рукам! Отдаю за ${formatRub(offer)}.`;
      return next;
    }
    const gapPct = (next.minAcceptPrice - offer) / next.minAcceptPrice;
    const moodDrop = Math.round(12 + gapPct * 95);
    next.mood = Math.max(0, next.mood - moodDrop);

    if (next.mood <= 0 || next.rounds >= next.maxRounds) {
      next.status = 'rejected';
      next.lastReply = 'Слишком дёшево, не будем тратить время. Сделка сорвана.';
      return next;
    }

    const step = Math.round(((next.counterOffer - Math.max(offer, next.minAcceptPrice)) * 0.45) / 1000) * 1000;
    next.counterOffer = Math.max(next.minAcceptPrice, next.counterOffer - Math.max(1000, step));
    next.lastReply =
      gapPct > 0.18
        ? `Не смешите, так дёшево не отдам. Минимум ${formatRub(next.counterOffer)}.`
        : `Почти рядом! Давайте сойдёмся на ${formatRub(next.counterOffer)}.`;
    return next;
  } else {
    if (offer <= next.maxAcceptPrice) {
      next.status = 'accepted';
      next.counterOffer = Math.max(offer, next.counterOffer);
      next.lastReply = `Договорились! Забираю за ${formatRub(offer)}.`;
      return next;
    }
    const gapPct = (offer - next.maxAcceptPrice) / next.maxAcceptPrice;
    const moodDrop = Math.round(12 + gapPct * 95);
    next.mood = Math.max(0, next.mood - moodDrop);

    if (next.mood <= 0 || next.rounds >= next.maxRounds) {
      next.status = 'rejected';
      next.lastReply = 'Для меня это дороговато, поищу другой вариант.';
      return next;
    }

    const step = Math.round(((Math.min(offer, next.maxAcceptPrice) - next.counterOffer) * 0.48) / 1000) * 1000;
    next.counterOffer = Math.min(next.maxAcceptPrice, next.counterOffer + Math.max(1000, step));
    next.lastReply = `Дорого, готов подняться только до ${formatRub(next.counterOffer)}.`;
    return next;
  }
}

export function getBusinessUpgradePrice(businessId: string, currentLevel: number): number {
  const def = BUSINESS_DEFS.find((b) => b.id === businessId);
  if (!def) return 0;
  return Math.round((def.basePrice * Math.pow(1.45, currentLevel)) / 10000) * 10000;
}

export function getDailyFinanceSummary(save: GameSaveData): {
  businessIncome: number;
  rentIncome: number;
  staffSalary: number;
  netPerDay: number;
} {
  let businessIncome = 0;
  for (const ob of save.businesses) {
    const def = BUSINESS_DEFS.find((b) => b.id === ob.id);
    if (def) {
      businessIncome += Math.round(def.baseIncomePerDay * (1 + (ob.level - 1) * 0.45));
    }
  }
  let rentIncome = 0;
  for (const it of save.ownedItems) {
    if (it.category === 'property' && it.dailyRent) {
      rentIncome += Math.round(it.dailyRent * (it.renovated ? 1.25 : 1));
    }
  }
  let staffSalary = 0;
  for (const st of save.staff) {
    const def = STAFF_DEFS.find((d) => d.id === st.roleId);
    if (def) staffSalary += def.salaryPerDay;
  }
  return {
    businessIncome,
    rentIncome,
    staffSalary,
    netPerDay: businessIncome + rentIncome - staffSalary,
  };
}

export function computeNetWorth(save: GameSaveData): number {
  let total = save.cash;
  for (const c of save.ownedCars) total += getCarTrueValue(c, save.trends);
  for (const it of save.ownedItems) total += getItemTrueValue(it, save.trends);
  for (const ob of save.businesses) {
    const def = BUSINESS_DEFS.find((b) => b.id === ob.id);
    if (def) total += Math.round(def.basePrice * ob.level * 0.8);
  }
  return Math.round(total);
}

export function advanceDay(save: GameSaveData, rng: RngFn = Math.random): {
  summary: ReturnType<typeof getDailyFinanceSummary>;
  repairedCount: number;
} {
  save.day += 1;
  const summary = getDailyFinanceSummary(save);
  save.cash = Math.max(0, save.cash + summary.netPerDay);

  // Mechanics auto-repair owned cars slightly each day
  const mechanicCount = save.staff.filter((s) => s.roleId === 'mechanic').length;
  let repairedCount = 0;
  if (mechanicCount > 0) {
    for (const car of save.ownedCars) {
      let fixedAny = false;
      for (const d of car.damages) {
        if (d.severity > 0) {
          d.severity = Math.max(0, Math.round((d.severity - 0.1 * mechanicCount) * 100) / 100);
          fixedAny = true;
        }
      }
      if (fixedAny) repairedCount++;
    }
  }

  // Refresh market trends and rotate part of the market listings
  save.trends = generateMarketTrends(rng);
  const tierCap = Math.min(6, 2 + Math.floor(save.level / 1.5) + (save.businesses.length > 0 ? 1 : 0));
  const scoutBonus = save.staff.some((s) => s.roleId === 'scout') || save.skills.analyst >= 1;

  save.marketCars = save.marketCars.map((c, idx) =>
    idx < 2 || rng() < 0.45
      ? generateCarListing(rng, tierCap, scoutBonus && rng() < 0.45, idx)
      : c,
  );
  // Ensure 6 stalls exist
  while (save.marketCars.length < 6) {
    save.marketCars.push(generateCarListing(rng, tierCap, scoutBonus && rng() < 0.45, save.marketCars.length));
  }

  const keepItems = save.marketItems.filter(() => rng() < 0.35).slice(0, 3);
  const newItems: FlippableItem[] = [
    generateItemListing(rng, 'gadget', scoutBonus && rng() < 0.5),
    generateItemListing(rng, 'gadget', false),
    generateItemListing(rng, 'pc_part', scoutBonus && rng() < 0.5),
    generateItemListing(rng, 'pc_part', false),
    generateItemListing(rng, 'property', scoutBonus && rng() < 0.45),
    generateItemListing(rng, 'property', false),
  ];
  save.marketItems = [...keepItems, ...newItems].slice(0, 9);

  const nw = computeNetWorth(save);
  if (nw > save.bestNetWorth) save.bestNetWorth = nw;
  save.lastSavedAt = Date.now();
  return { summary, repairedCount };
}

export function createHiredStaff(roleId: StaffDefinitionRole, day: number, rng: RngFn = Math.random) {
  return {
    id: makeId('emp', rng),
    roleId,
    name: pick(STAFF_NAMES, rng),
    hiredDay: day,
  };
}

type StaffDefinitionRole = 'mechanic' | 'appraiser' | 'salesperson' | 'scout';

export function upgradeSkillCost(skillId: SkillId, currentLevel: number): number | null {
  const def = SKILLS.find((s) => s.id === skillId);
  if (!def || currentLevel >= def.maxLevel) return null;
  return def.costs[currentLevel];
}

export function serializeSave(save: GameSaveData): string {
  return JSON.stringify({ ...save, lastSavedAt: Date.now() });
}

export function deserializeSave(raw: string | null): GameSaveData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    if (!parsed || typeof parsed.cash !== 'number' || !Array.isArray(parsed.ownedCars) || parsed.ownedCars.length === 0) {
      return null;
    }
    const base = createInitialSave();
    return {
      ...base,
      ...parsed,
      skills: { ...base.skills, ...(parsed.skills || {}) },
      settings: { ...base.settings, ...(parsed.settings || {}) },
      trends: Array.isArray(parsed.trends) && parsed.trends.length ? parsed.trends : base.trends,
      marketCars: Array.isArray(parsed.marketCars) && parsed.marketCars.length ? parsed.marketCars : base.marketCars,
      marketItems: Array.isArray(parsed.marketItems) && parsed.marketItems.length ? parsed.marketItems : base.marketItems,
      ownedItems: Array.isArray(parsed.ownedItems) ? parsed.ownedItems : [],
      staff: Array.isArray(parsed.staff) ? parsed.staff : [],
      businesses: Array.isArray(parsed.businesses) ? parsed.businesses : [],
    };
  } catch {
    return null;
  }
}

export function loadSaveFromStorage(): GameSaveData | null {
  try {
    return deserializeSave(localStorage.getItem(SAVE_KEY));
  } catch {
    return null;
  }
}

export function saveToStorage(save: GameSaveData): boolean {
  try {
    localStorage.setItem(SAVE_KEY, serializeSave(save));
    return true;
  } catch {
    return false;
  }
}

export function clearStorageSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}
