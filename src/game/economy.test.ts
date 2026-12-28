import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceDay,
  computeNetWorth,
  createHaggleSession,
  createInitialSave,
  deserializeSave,
  getCarDamageBreakdown,
  getCarTrueValue,
  getPriceEstimateRange,
  serializeSave,
  stepHaggleOffer,
} from './economy';

function makeSeededRng(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('initial save includes starter car, cash, market listings, and skill point', () => {
  const save = createInitialSave(makeSeededRng(10));
  assert.ok(save.cash >= 1_000_000);
  assert.equal(save.ownedCars.length, 1);
  assert.equal(save.marketCars.length, 6);
  assert.ok(save.marketItems.length >= 6);
  assert.equal(save.skillPoints, 1);
});

test('damage breakdown computes exact loss and cheaper repair cost', () => {
  const save = createInitialSave(makeSeededRng(7));
  const car = save.marketCars.find((c) => c.damages.some((d) => d.severity > 0.1));
  assert.ok(car, 'expected a market car with damage');
  const b = getCarDamageBreakdown(car);
  assert.ok(b.totalLossRub > 0);
  assert.ok(b.totalRepairCost > 0);
  assert.ok(b.totalRepairCost < b.totalLossRub, 'repair should restore more value than it costs');

  const brokenValue = getCarTrueValue(car);
  const fixedCar = {
    ...car,
    damages: car.damages.map((d) => ({ ...d, severity: 0 })),
  };
  assert.ok(getCarTrueValue(fixedCar) > brokenValue);
});

test('appraisal skill narrows price estimate until exact price at level 3', () => {
  const trueVal = 1_500_000;
  const r0 = getPriceEstimateRange(trueVal, 0, 0, 'car_abc');
  const r1 = getPriceEstimateRange(trueVal, 1, 0, 'car_abc');
  const r2 = getPriceEstimateRange(trueVal, 2, 0, 'car_abc');
  const r3 = getPriceEstimateRange(trueVal, 3, 0, 'car_abc');
  const rStaff = getPriceEstimateRange(trueVal, 2, 1, 'car_abc');

  assert.equal(r0.exact, false);
  assert.ok(r0.max - r0.min > r1.max - r1.min);
  assert.ok(r1.max - r1.min > r2.max - r2.min);
  assert.equal(r3.exact, true);
  assert.equal(r3.min, trueVal);
  assert.equal(r3.max, trueVal);
  assert.equal(rStaff.exact, true);
});

test('haggle negotiation accepts reasonable offer and drops price on defect tactic', () => {
  let state = createHaggleSession('buy', 'car', 'c1', 'Веста Спорт', 1_000_000, 'calm', 1);
  const initialCounter = state.counterOffer;
  state = stepHaggleOffer(state, state.currentOffer, 'defects', 160_000);
  assert.ok(state.counterOffer < initialCounter, 'pointing out defects should lower counter offer');

  const accepted = stepHaggleOffer(state, state.minAcceptPrice + 5000, 'offer');
  assert.equal(accepted.status, 'accepted');
});

test('haggle rejects insulting lowball offers and tracks mood', () => {
  let state = createHaggleSession('buy', 'item', 'i1', 'RTX 4090', 200_000, 'strict', 0);
  for (let i = 0; i < 6 && state.status === 'active'; i++) {
    state = stepHaggleOffer(state, 50_000, 'offer');
  }
  assert.equal(state.status, 'rejected');
});

test('advanceDay computes business income, rent, salary, and refreshes markets', () => {
  const rng = makeSeededRng(99);
  const save = createInitialSave(rng);
  save.businesses.push({ id: 'car_wash', level: 1 });
  const cashBefore = save.cash;
  const { summary } = advanceDay(save, rng);
  assert.equal(save.day, 2);
  assert.ok(summary.businessIncome > 0);
  assert.equal(save.cash, cashBefore + summary.netPerDay);
  assert.ok(computeNetWorth(save) > save.cash);
});

test('save serialization roundtrips accurately', () => {
  const save = createInitialSave(makeSeededRng(123));
  save.cash = 987_654;
  save.skills.appraisal = 2;
  const raw = serializeSave(save);
  const restored = deserializeSave(raw);
  assert.ok(restored);
  assert.equal(restored.cash, 987_654);
  assert.equal(restored.skills.appraisal, 2);
  assert.equal(restored.ownedCars.length, save.ownedCars.length);
  assert.equal(deserializeSave('{broken json'), null);
});
