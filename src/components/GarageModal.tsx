import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Droplets, HandCoins, PaintBucket, Wrench, X } from 'lucide-react';
import { PAINT_SWATCHES } from '../game/catalog';
import {
  formatRub,
  getCarDamageBreakdown,
  getCarTrueValue,
  getRepairCostDiscount,
  getSellPriceBonus,
} from '../game/economy';
import { CarListing, CarTuning, DamagePartId, GameSaveData } from '../game/types';

interface GarageModalProps {
  save: GameSaveData;
  onClose: () => void;
  onSelectCar: (carId: string) => void;
  onRepairPart: (carId: string, partId: DamagePartId) => void;
  onWashCar: (carId: string) => void;
  onUpdateTuning: (carId: string, patch: Partial<CarTuning>, cost: number) => void;
  onSellCar: (carId: string) => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  onClose,
  onSelectCar,
  onRepairPart,
  onWashCar,
  onUpdateTuning,
  onSellCar,
}) => {
  const [tab, setTab] = useState<'repair' | 'tune' | 'paint' | 'fleet'>('tune');
  const [collapsed, setCollapsed] = useState(false);

  const car: CarListing =
    save.ownedCars.find((c) => c.id === save.activeCarId) ?? save.ownedCars[0];
  const discount = getRepairCostDiscount(save);
  const dmg = getCarDamageBreakdown(car);
  const hasCarWash = save.businesses.some((b) => b.id === 'car_wash');
  const washCost = hasCarWash ? 0 : Math.round(6000 * (1 - discount));
  const trueVal = getCarTrueValue(car, save.trends);
  const estSell = Math.round(trueVal * (1 + getSellPriceBonus(save, 'car')));

  const tuneCost = (base: number) => Math.round(base * (1 - discount * 0.6));

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 pointer-events-none flex flex-col items-center px-2 pb-2 sm:pb-4">
      {/* Top Bar leaving center 3D turntable car 100% visible */}
      <div className="fixed top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
        <div
          className="pointer-events-auto px-4 py-2 rounded-lg border border-amber-500/40 shadow-lg"
          style={{ backgroundColor: 'rgba(18, 22, 28, 0.92)' }}
        >
          <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
            Гараж и Тюнинг (крути мышь)
          </div>
          <div className="text-base sm:text-lg font-display font-black text-white">
            {car.brand} {car.name} <span className="text-xs text-slate-400">({car.year})</span>
          </div>
          <div className="text-xs font-bold text-emerald-400 tabular-nums">
            Оценка продажи: ~{formatRub(estSell)}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <div
            className="px-3.5 py-2 rounded-lg border border-white/15 font-display font-extrabold text-sm text-amber-400 tabular-nums"
            style={{ backgroundColor: 'rgba(18, 22, 28, 0.92)' }}
          >
            {formatRub(save.cash)}
          </div>
          <button
            type="button"
            aria-label="Выехать из гаража"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Выехать</span>
          </button>
        </div>
      </div>

      {/* Collapse Toggle Tab */}
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="pointer-events-auto mb-1 px-4 py-1 rounded-t-lg border border-b-0 border-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
        style={{ backgroundColor: 'rgba(20, 24, 31, 0.94)' }}
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {collapsed ? 'Показать меню тюнинга' : 'Свернуть панель'}
      </button>

      {/* Bottom Dock */}
      {!collapsed && (
        <div
          className="pointer-events-auto w-full max-w-4xl rounded-xl border border-white/15 p-3 shadow-2xl"
          style={{ backgroundColor: 'rgba(20, 24, 31, 0.95)' }}
        >
          <div className="flex items-center justify-between gap-2 mb-3 overflow-x-auto">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['tune', 'Тюнинг'],
                  ['paint', 'Покраска'],
                  ['repair', `Ремонт${dmg.totalLossRub > 0 ? ' (!)' : ''}`],
                  ['fleet', `Автопарк (${save.ownedCars.length})`],
                ] as [typeof tab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold whitespace-nowrap cursor-pointer ${
                    tab === id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={save.cash < washCost || car.tuning.cleanliness >= 99}
              onClick={() => onWashCar(car.id)}
              className="px-3 py-1.5 rounded-md bg-sky-600/80 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5" />
              <span>Мойка ({washCost === 0 ? 'бесплатно' : formatRub(washCost)})</span>
            </button>
          </div>

          {tab === 'tune' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              <TuneBtn
                label={`Чип ДВС Ст.${car.tuning.engineStage}`}
                sub={car.tuning.engineStage < 3 ? formatRub(tuneCost(65_000 * (car.tuning.engineStage + 1))) : 'Макс.'}
                disabled={car.tuning.engineStage >= 3 || save.cash < tuneCost(65_000 * (car.tuning.engineStage + 1))}
                onClick={() =>
                  onUpdateTuning(
                    car.id,
                    { engineStage: car.tuning.engineStage + 1 },
                    tuneCost(65_000 * (car.tuning.engineStage + 1)),
                  )
                }
              />
              <TuneBtn
                label={`Тормоза Ст.${car.tuning.brakeStage}`}
                sub={car.tuning.brakeStage < 3 ? formatRub(tuneCost(40_000 * (car.tuning.brakeStage + 1))) : 'Макс.'}
                disabled={car.tuning.brakeStage >= 3 || save.cash < tuneCost(40_000 * (car.tuning.brakeStage + 1))}
                onClick={() =>
                  onUpdateTuning(
                    car.id,
                    { brakeStage: car.tuning.brakeStage + 1 },
                    tuneCost(40_000 * (car.tuning.brakeStage + 1)),
                  )
                }
              />
              <TuneBtn
                label={car.tuning.spoiler ? 'Спойлер ✓' : 'Спойлер'}
                sub={car.tuning.spoiler ? 'Снять (0 ₽)' : formatRub(tuneCost(32_000))}
                disabled={!car.tuning.spoiler && save.cash < tuneCost(32_000)}
                onClick={() =>
                  onUpdateTuning(car.id, { spoiler: !car.tuning.spoiler }, car.tuning.spoiler ? 0 : tuneCost(32_000))
                }
              />
              <TuneBtn
                label={car.tuning.tint ? 'Тонировка ✓' : 'Тонировка'}
                sub={car.tuning.tint ? 'Снять (0 ₽)' : formatRub(tuneCost(18_000))}
                disabled={!car.tuning.tint && save.cash < tuneCost(18_000)}
                onClick={() =>
                  onUpdateTuning(car.id, { tint: !car.tuning.tint }, car.tuning.tint ? 0 : tuneCost(18_000))
                }
              />
              <TuneBtn
                label={car.tuning.lowered ? 'Занижение ✓' : 'Занижение'}
                sub={car.tuning.lowered ? 'Сток (0 ₽)' : formatRub(tuneCost(25_000))}
                disabled={!car.tuning.lowered && save.cash < tuneCost(25_000)}
                onClick={() =>
                  onUpdateTuning(car.id, { lowered: !car.tuning.lowered }, car.tuning.lowered ? 0 : tuneCost(25_000))
                }
              />
            </div>
          )}

          {tab === 'paint' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <PaintBucket className="w-4 h-4 text-amber-400" />
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.color}
                    type="button"
                    title={sw.name}
                    aria-label={`Цвет ${sw.name}`}
                    onClick={() => onUpdateTuning(car.id, { color: sw.color }, tuneCost(15_000))}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform active:scale-90 ${
                      car.tuning.color === sw.color ? 'border-white scale-110' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: sw.color }}
                  />
                ))}
                <span className="text-[11px] text-slate-400 ml-1">Покраска: {formatRub(tuneCost(15_000))}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['gloss', 'metallic', 'matte'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onUpdateTuning(car.id, { finish: f }, tuneCost(12_000))}
                    className={`px-3 py-1 rounded text-xs font-bold border cursor-pointer ${
                      car.tuning.finish === f
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-800 text-slate-300 border-white/10'
                    }`}
                  >
                    {f === 'gloss' ? 'Глянец' : f === 'metallic' ? 'Металлик' : 'Мат'}
                  </button>
                ))}
                {(['stock', 'sport', 'gold', 'dark'] as const).map((rim) => (
                  <button
                    key={rim}
                    type="button"
                    onClick={() => onUpdateTuning(car.id, { rimStyle: rim }, tuneCost(22_000))}
                    className={`px-3 py-1 rounded text-xs font-bold border cursor-pointer ${
                      car.tuning.rimStyle === rim
                        ? 'bg-sky-500 text-slate-950 border-sky-400'
                        : 'bg-slate-800 text-slate-300 border-white/10'
                    }`}
                  >
                    Диски: {rim === 'stock' ? 'Сток' : rim === 'sport' ? 'Хром' : rim === 'gold' ? 'Золото' : 'Чёрные'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'repair' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {dmg.parts.map((p) => {
                const discounted = Math.round(p.repairCost * (1 - discount));
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900 border border-white/10"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{p.label}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.severity <= 0.01 ? 'Исправно' : `Потеря цены: -${formatRub(p.lossRub)}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={p.severity <= 0.01 || save.cash < discounted}
                      onClick={() => onRepairPart(car.id, p.id)}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-35 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Wrench className="w-3 h-3" />
                      <span>{p.severity <= 0.01 ? 'Ок' : formatRub(discounted)}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'fleet' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-36 overflow-y-auto perekup-scroll">
              {save.ownedCars.map((c) => {
                const active = c.id === car.id;
                const val = Math.round(getCarTrueValue(c, save.trends) * (1 + getSellPriceBonus(save, 'car')));
                return (
                  <div
                    key={c.id}
                    className={`p-2.5 rounded-lg border ${
                      active ? 'bg-slate-800 border-amber-500' : 'bg-slate-900 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-white truncate">
                        {c.brand} {c.name}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/30"
                        style={{ backgroundColor: c.tuning.color }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      Цена: ~{formatRub(val)}
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      {!active && (
                        <button
                          type="button"
                          onClick={() => onSelectCar(c.id)}
                          className="flex-1 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Сесть
                        </button>
                      )}
                      {save.ownedCars.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onSellCar(c.id)}
                          className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <HandCoins className="w-3 h-3" />
                          <span>Продать</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const TuneBtn: React.FC<{
  label: string;
  sub: string;
  disabled?: boolean;
  onClick: () => void;
}> = ({ label, sub, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className="p-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 disabled:opacity-40 text-left cursor-pointer"
  >
    <div className="text-xs font-bold text-white">{label}</div>
    <div className="text-[11px] font-semibold text-amber-400 tabular-nums mt-0.5">{sub}</div>
  </button>
);
