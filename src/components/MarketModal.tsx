import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  HandCoins,
  Search,
  Sparkles,
  TrendingUp,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  createHaggleSession,
  formatRub,
  getCarDamageBreakdown,
  getCarTrueValue,
  getInspectionCost,
  getItemDamagePenalty,
  getItemTrueValue,
  getPriceEstimateRange,
  stepHaggleOffer,
} from '../game/economy';
import { CarListing, FlippableItem, GameSaveData, HaggleState } from '../game/types';

export type MarketTab = 'cars' | 'gadgets' | 'properties';

interface MarketModalProps {
  save: GameSaveData;
  initialTab: MarketTab;
  focusCarId?: string | null;
  onClose: () => void;
  onInspectCar: (carId: string) => void;
  onBuyCar: (carId: string, finalPrice: number) => void;
  onInspectItem: (itemId: string) => void;
  onBuyItem: (itemId: string, finalPrice: number) => void;
  onRefreshDay: () => void;
  onPlayClick: () => void;
}

export const MarketModal: React.FC<MarketModalProps> = ({
  save,
  initialTab,
  focusCarId,
  onClose,
  onInspectCar,
  onBuyCar,
  onInspectItem,
  onBuyItem,
  onRefreshDay,
  onPlayClick,
}) => {
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const [selectedCarId, setSelectedCarId] = useState<string | null>(
    focusCarId ?? save.marketCars[0]?.id ?? null,
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [haggle, setHaggle] = useState<HaggleState | null>(null);
  const [offerInput, setOfferInput] = useState<number>(0);

  const appraiserCount = save.staff.filter((s) => s.roleId === 'appraiser').length;
  const diagnostLvl = save.skills.diagnost;
  const appraisalLvl = save.skills.appraisal;
  const showHot = save.skills.analyst >= 1 || save.staff.some((s) => s.roleId === 'scout');

  const filteredItems = useMemo(() => {
    if (tab === 'gadgets') {
      return save.marketItems.filter((i) => i.category === 'gadget' || i.category === 'pc_part');
    }
    return save.marketItems.filter((i) => i.category === 'property');
  }, [save.marketItems, tab]);

  const activeCar: CarListing | undefined =
    save.marketCars.find((c) => c.id === selectedCarId) ?? save.marketCars[0];
  const activeItem: FlippableItem | undefined =
    filteredItems.find((i) => i.id === selectedItemId) ?? filteredItems[0];

  const startCarHaggle = (car: CarListing) => {
    onPlayClick();
    const h = createHaggleSession(
      'buy',
      'car',
      car.id,
      `${car.brand} ${car.name} (${car.year})`,
      car.askPrice,
      car.sellerPersonality,
      save.skills.charisma,
    );
    setHaggle(h);
    setOfferInput(h.currentOffer);
  };

  const startItemHaggle = (item: FlippableItem) => {
    onPlayClick();
    const h = createHaggleSession(
      'buy',
      'item',
      item.id,
      item.name,
      item.askPrice,
      item.sellerPersonality,
      save.skills.charisma,
    );
    setHaggle(h);
    setOfferInput(h.currentOffer);
  };

  const submitTactic = (tactic: 'offer' | 'defects' | 'cash' | 'charm') => {
    if (!haggle) return;
    onPlayClick();
    let knownLoss = 0;
    if (haggle.assetKind === 'car') {
      const c = save.marketCars.find((x) => x.id === haggle.assetId);
      if (c && c.inspectLevelDone > 0) {
        knownLoss = getCarDamageBreakdown(c)
          .parts.filter((p) => p.inspected)
          .reduce((s, p) => s + p.lossRub, 0);
      }
    } else {
      const it = save.marketItems.find((x) => x.id === haggle.assetId);
      if (it && it.inspected) knownLoss = getItemDamagePenalty(it);
    }
    const next = stepHaggleOffer(haggle, offerInput, tactic, knownLoss);
    setHaggle(next);
    if (next.status === 'active') {
      setOfferInput(Math.min(offerInput, next.counterOffer));
    }
  };

  const confirmDeal = (price: number) => {
    if (!haggle) return;
    if (haggle.assetKind === 'car') {
      onBuyCar(haggle.assetId, price);
    } else {
      onBuyItem(haggle.assetId, price);
    }
    setHaggle(null);
  };

  const activeTrend =
    tab === 'cars'
      ? save.trends.find((t) => t.category === 'car')
      : tab === 'properties'
        ? save.trends.find((t) => t.category === 'property')
        : save.trends.find((t) => t.category === 'pc_part');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.72)' }}
      role="dialog"
      aria-label="Рынок и торг"
    >
      <div
        className="w-full max-w-5xl h-[92vh] sm:h-[85vh] rounded-xl border border-white/15 flex flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: 'rgba(20, 24, 31, 0.98)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-2">
            {(
              [
                ['cars', 'Авторынок'],
                ['gadgets', 'Гаджеты и ПК'],
                ['properties', 'Недвижимость'],
              ] as [MarketTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onPlayClick();
                  setTab(id);
                  setHaggle(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  tab === id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {activeTrend && (
              <div className="hidden md:flex items-center gap-1 text-xs font-bold text-slate-300">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                <span>Тренд:</span>
                <span className={activeTrend.multiplier >= 1 ? 'text-emerald-400' : 'text-rose-400'}>
                  {activeTrend.multiplier >= 1 ? '+' : ''}
                  {Math.round((activeTrend.multiplier - 1) * 100)}%
                </span>
              </div>
            )}
            <div className="text-sm font-display font-extrabold text-amber-400 tabular-nums">
              {formatRub(save.cash)}
            </div>
            <button
              type="button"
              aria-label="Следующий день (обновить лоты)"
              onClick={() => {
                setHaggle(null);
                onRefreshDay();
              }}
              className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-white/10 cursor-pointer"
            >
              +1 день
            </button>
            <button
              type="button"
              aria-label="Закрыть рынок"
              onClick={onClose}
              className="w-8 h-8 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {haggle ? (
          <div className="flex-1 overflow-y-auto perekup-scroll p-4 sm:p-6 flex flex-col justify-between max-w-2xl mx-auto w-full">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <div className="text-xs font-bold uppercase text-amber-400">Торг с продавцом</div>
                  <h3 className="text-xl font-display font-black text-white">{haggle.assetName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setHaggle(null)}
                  className="text-xs font-bold text-slate-400 hover:text-white underline cursor-pointer"
                >
                  Назад к лоту
                </button>
              </div>

              {/* Mood / Patience bar */}
              <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5 mb-4">
                <div className="flex justify-between text-xs font-bold mb-1.5">
                  <span className="text-slate-300">Терпение продавца</span>
                  <span className="text-amber-400 tabular-nums">
                    {haggle.mood}% · Раунд {haggle.rounds}/{haggle.maxRounds}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-slate-800 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${haggle.mood}%`,
                      backgroundColor:
                        haggle.mood > 55 ? '#22c55e' : haggle.mood > 25 ? '#f59e0b' : '#ef4444',
                    }}
                  />
                </div>
              </div>

              {/* Seller Reply Bubble */}
              <div className="rounded-xl bg-slate-800/90 border border-amber-500/30 p-4 mb-5">
                <div className="text-xs uppercase font-bold text-amber-400 mb-1">Ответ продавца</div>
                <p className="text-base font-medium text-white">«{haggle.lastReply}»</p>
                <div className="mt-3 flex items-baseline justify-between border-t border-white/10 pt-2.5">
                  <span className="text-xs text-slate-400 font-bold">Текущая цена продавца:</span>
                  <span className="text-2xl font-display font-black text-emerald-400 tabular-nums">
                    {formatRub(haggle.counterOffer)}
                  </span>
                </div>
              </div>

              {haggle.status === 'active' ? (
                <>
                  {/* Offer slider & input */}
                  <div className="rounded-lg bg-slate-900 border border-white/10 p-4 mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <label htmlFor="offer-slider" className="text-xs font-bold text-slate-300">
                        Ваше предложение:
                      </label>
                      <span className="text-xl font-display font-extrabold text-white tabular-nums">
                        {formatRub(offerInput)}
                      </span>
                    </div>
                    <input
                      id="offer-slider"
                      type="range"
                      min={Math.round((haggle.baseTargetPrice * 0.55) / 1000) * 1000}
                      max={haggle.counterOffer}
                      step={haggle.baseTargetPrice >= 1_000_000 ? 10000 : 1000}
                      value={Math.min(offerInput, haggle.counterOffer)}
                      onChange={(e) => setOfferInput(Number(e.target.value))}
                      className="w-full accent-amber-500 cursor-pointer"
                    />
                    <div className="flex justify-between text-[11px] text-slate-500 mt-1 tabular-nums">
                      <span>{formatRub(Math.round(haggle.baseTargetPrice * 0.55))}</span>
                      <span>{formatRub(haggle.counterOffer)}</span>
                    </div>
                  </div>

                  {/* Negotiation Tactics */}
                  <div className="grid grid-cols-3 gap-2 mb-4">
                    <button
                      type="button"
                      disabled={haggle.usedDefectArgument}
                      onClick={() => submitTactic('defects')}
                      className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 hover:bg-amber-900/40 disabled:opacity-40 text-xs font-bold text-amber-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Указать дефекты
                    </button>
                    <button
                      type="button"
                      disabled={haggle.usedCashArgument}
                      onClick={() => submitTactic('cash')}
                      className="p-2.5 rounded-lg border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-900/40 disabled:opacity-40 text-xs font-bold text-emerald-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Наличка сразу
                    </button>
                    <button
                      type="button"
                      disabled={haggle.usedCharmArgument}
                      onClick={() => submitTactic('charm')}
                      className="p-2.5 rounded-lg border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 disabled:opacity-40 text-xs font-bold text-sky-200 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Обаяние / Уважение
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => submitTactic('offer')}
                      className="py-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
                    >
                      ПРЕДЛОЖИТЬ {formatRub(offerInput)}
                    </button>
                    <button
                      type="button"
                      disabled={save.cash < haggle.counterOffer}
                      onClick={() => confirmDeal(haggle.counterOffer)}
                      className="py-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-display font-extrabold text-sm cursor-pointer"
                    >
                      ЗАБРАТЬ ЗА {formatRub(haggle.counterOffer)}
                    </button>
                  </div>
                </>
              ) : haggle.status === 'accepted' ? (
                <div className="rounded-xl bg-emerald-950/60 border border-emerald-500/50 p-5 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
                  <div className="text-lg font-display font-black text-white mb-3">
                    Продавец согласен на {formatRub(haggle.counterOffer)}!
                  </div>
                  <button
                    type="button"
                    disabled={save.cash < haggle.counterOffer}
                    onClick={() => confirmDeal(haggle.counterOffer)}
                    className="px-8 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
                  >
                    {save.cash < haggle.counterOffer ? 'Недостаточно средств' : 'ПОДПИСАТЬ СДЕЛКУ'}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-rose-950/60 border border-rose-500/50 p-5 text-center">
                  <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto mb-2" />
                  <div className="text-lg font-bold text-white mb-3">Сделка сорвалась</div>
                  <button
                    type="button"
                    onClick={() => setHaggle(null)}
                    className="px-6 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-sm font-bold cursor-pointer"
                  >
                    Выбрать другой лот
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0">
            {/* Left List */}
            <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-white/10 overflow-y-auto perekup-scroll p-3 space-y-2 max-h-[36vh] md:max-h-none">
              {tab === 'cars'
                ? save.marketCars.map((car) => {
                    const selected = activeCar?.id === car.id;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => {
                          onPlayClick();
                          setSelectedCarId(car.id);
                        }}
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-slate-800 border-amber-500'
                            : 'bg-slate-900/70 border-white/10 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                              style={{ backgroundColor: car.tuning.color }}
                            />
                            <div>
                              <div className="font-bold text-sm text-white leading-tight">
                                {car.brand} {car.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {car.year} г. · {car.mileageKm.toLocaleString('ru-RU')} км
                              </div>
                            </div>
                          </div>
                          {car.isHotDeal && showHot && (
                            <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-sm font-display font-extrabold text-amber-400 tabular-nums">
                            {formatRub(car.askPrice)}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                            {car.inspectLevelDone >= 4 ? 'Осмотрена' : car.inspectLevelDone > 0 ? `Осмотр ${car.inspectLevelDone}/4` : 'Не осмотрена'}
                          </span>
                        </div>
                      </button>
                    );
                  })
                : filteredItems.map((item) => {
                    const selected = activeItem?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onPlayClick();
                          setSelectedItemId(item.id);
                        }}
                        className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-slate-800 border-amber-500'
                            : 'bg-slate-900/70 border-white/10 hover:bg-slate-800/70'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm text-white leading-tight">{item.name}</div>
                            <div className="text-[11px] text-slate-400">
                              {item.category === 'property'
                                ? `Аренда: ${formatRub(item.dailyRent ?? 0)}/день`
                                : item.category === 'pc_part'
                                  ? 'Комплектующие ПК'
                                  : 'Гаджет'}
                            </div>
                          </div>
                          {item.isHotDeal && showHot && (
                            <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                          )}
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-sm font-display font-extrabold text-amber-400 tabular-nums">
                            {formatRub(item.askPrice)}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                            {item.inspected ? 'Осмотрено' : 'Скрытые нюансы'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
            </div>

            {/* Right Detail Panel */}
            <div className="md:col-span-7 overflow-y-auto perekup-scroll p-4 sm:p-5 flex flex-col">
              {tab === 'cars' && activeCar ? (
                <CarDetailPane
                  car={activeCar}
                  cash={save.cash}
                  appraisalLvl={appraisalLvl}
                  diagnostLvl={diagnostLvl}
                  appraiserCount={appraiserCount}
                  trends={save.trends}
                  onInspect={() => onInspectCar(activeCar.id)}
                  onHaggle={() => startCarHaggle(activeCar)}
                  onBuyNow={() => onBuyCar(activeCar.id, activeCar.askPrice)}
                />
              ) : activeItem ? (
                <ItemDetailPane
                  item={activeItem}
                  cash={save.cash}
                  appraisalLvl={appraisalLvl}
                  diagnostLvl={diagnostLvl}
                  appraiserCount={appraiserCount}
                  trends={save.trends}
                  onInspect={() => onInspectItem(activeItem.id)}
                  onHaggle={() => startItemHaggle(activeItem)}
                  onBuyNow={() => onBuyItem(activeItem.id, activeItem.askPrice)}
                />
              ) : (
                <div className="m-auto text-slate-400 text-sm">
                  Все лоты выкуплены. Нажмите «+1 день», чтобы обновить рынок.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const CarDetailPane: React.FC<{
  car: CarListing;
  cash: number;
  appraisalLvl: number;
  diagnostLvl: number;
  appraiserCount: number;
  trends: GameSaveData['trends'];
  onInspect: () => void;
  onHaggle: () => void;
  onBuyNow: () => void;
}> = ({ car, cash, appraisalLvl, diagnostLvl, appraiserCount, trends, onInspect, onHaggle, onBuyNow }) => {
  const trueVal = getCarTrueValue(car, trends);
  const est = getPriceEstimateRange(trueVal, appraisalLvl, appraiserCount, car.id);
  const dmg = getCarDamageBreakdown(car);
  const inspectCost = getInspectionCost(car.baseMarketPrice, diagnostLvl);
  const canInspectMore = car.inspectLevelDone < 4;

  const knownLoss = dmg.parts.filter((p) => p.inspected).reduce((s, p) => s + p.lossRub, 0);

  return (
    <div className="flex flex-col h-full justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="text-2xl font-display font-black text-white">
              {car.brand} {car.name}
            </h3>
            <div className="text-xs font-semibold text-slate-400">
              {car.year} год · Пробег {car.mileageKm.toLocaleString('ru-RU')} км · Продавец:{' '}
              {car.sellerPersonality === 'urgent'
                ? 'срочная продажа'
                : car.sellerPersonality === 'strict'
                  ? 'жёсткий'
                  : 'спокойный'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400">Цена продавца</div>
            <div className="text-2xl font-display font-black text-amber-400 tabular-nums">
              {formatRub(car.askPrice)}
            </div>
          </div>
        </div>

        {/* Appraisal estimate block */}
        <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5 mb-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Рыночная оценка (Навык «Оценка» Ур. {appraisalLvl})
            </div>
            {est.exact && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                ТОЧНАЯ ЦЕНА
              </span>
            )}
          </div>
          <div className="mt-1.5 text-lg font-display font-extrabold text-sky-300 tabular-nums">
            {est.exact ? formatRub(est.min) : `${formatRub(est.min)} — ${formatRub(est.max)}`}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {est.exact
              ? 'Вы точно знаете справедливую стоимость этого авто с учётом состояния.'
              : `Погрешность ±${Math.round(est.errorPct * 100)}%. Прокачайте «Глаз-алмаз» или наймите оценщика.`}
          </div>
        </div>

        {/* Damage Inspection Table */}
        <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5 mb-3">
          <div className="flex items-center justify-between mb-2.5">
            <div className="text-xs font-bold text-slate-200">
              Осмотр повреждений ({car.inspectLevelDone}/4)
            </div>
            {knownLoss > 0 && diagnostLvl >= 1 && (
              <div className="text-xs font-extrabold text-rose-400 tabular-nums">
                В минус: -{formatRub(knownLoss)}
              </div>
            )}
          </div>
          <div className="space-y-2">
            {dmg.parts.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 p-2 rounded bg-slate-800/70 border border-white/5 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-100">{p.label}</div>
                  <div className="text-[11px] text-slate-400">
                    {p.inspected ? p.note : 'Не проверено — проведите осмотр'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {p.inspected ? (
                    p.severity <= 0.03 ? (
                      <span className="font-bold text-emerald-400">Идеал</span>
                    ) : (
                      <>
                        <div className="font-extrabold text-rose-400 tabular-nums">
                          {diagnostLvl >= 2 ? `-${formatRub(p.lossRub)}` : `Износ ${Math.round(p.severity * 100)}%`}
                        </div>
                        {diagnostLvl >= 2 && (
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            Ремонт ~{formatRub(p.repairCost)}
                          </div>
                        )}
                      </>
                    )
                  ) : (
                    <span className="text-slate-500 font-bold">???</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {diagnostLvl < 2 && (
            <div className="mt-2 text-[11px] text-amber-300/90">
              Прокачайте навык «Диагност» до Ур. 2, чтобы видеть точный минус в рублях от каждого повреждения!
            </div>
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={!canInspectMore || cash < inspectCost}
          onClick={onInspect}
          className="py-3 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>{canInspectMore ? `Осмотреть (${formatRub(inspectCost)})` : 'Полный осмотр'}</span>
        </button>
        <button
          type="button"
          onClick={onHaggle}
          className="py-3 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <HandCoins className="w-4 h-4" />
          <span>ТОРГОВАТЬСЯ</span>
        </button>
        <button
          type="button"
          disabled={cash < car.askPrice}
          onClick={onBuyNow}
          className="py-3 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
        >
          Купить сразу
        </button>
      </div>
    </div>
  );
};

const ItemDetailPane: React.FC<{
  item: FlippableItem;
  cash: number;
  appraisalLvl: number;
  diagnostLvl: number;
  appraiserCount: number;
  trends: GameSaveData['trends'];
  onInspect: () => void;
  onHaggle: () => void;
  onBuyNow: () => void;
}> = ({ item, cash, appraisalLvl, diagnostLvl, appraiserCount, trends, onInspect, onHaggle, onBuyNow }) => {
  const trueVal = getItemTrueValue(item, trends);
  const est = getPriceEstimateRange(trueVal, appraisalLvl, appraiserCount, item.id);
  const penalty = getItemDamagePenalty(item);
  const inspectCost = getInspectionCost(item.baseMarketPrice, diagnostLvl);

  return (
    <div className="flex flex-col h-full justify-between gap-4">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="text-2xl font-display font-black text-white">{item.name}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{item.description}</p>
            {item.category === 'property' && item.dailyRent && (
              <div className="mt-1.5 inline-block px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 text-xs font-bold tabular-nums">
                Пассивная аренда: +{formatRub(item.dailyRent)} / день
              </div>
            )}
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400">Цена</div>
            <div className="text-2xl font-display font-black text-amber-400 tabular-nums">
              {formatRub(item.askPrice)}
            </div>
          </div>
        </div>

        <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5 mb-4">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-300">Рыночная оценка</div>
            {est.exact && (
              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                ТОЧНО
              </span>
            )}
          </div>
          <div className="mt-1 text-lg font-display font-extrabold text-sky-300 tabular-nums">
            {est.exact ? formatRub(est.min) : `${formatRub(est.min)} — ${formatRub(est.max)}`}
          </div>
        </div>

        <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-200">Состояние и дефекты</span>
            {item.inspected && penalty > 0 && diagnostLvl >= 1 && (
              <span className="text-xs font-extrabold text-rose-400 tabular-nums">
                В минус: -{formatRub(penalty)}
              </span>
            )}
          </div>
          {!item.inspected ? (
            <div className="text-xs text-slate-400">
              Проведите осмотр, чтобы проверить скрытые дефекты перед торгом.
            </div>
          ) : item.defects.length === 0 ? (
            <div className="text-xs font-bold text-emerald-400">Дефектов не обнаружено — отличное состояние!</div>
          ) : (
            <ul className="space-y-1.5">
              {item.defects.map((d) => (
                <li
                  key={d.id}
                  className="flex justify-between text-xs p-2 rounded bg-slate-800/70 border border-white/5"
                >
                  <span className="text-slate-200 font-semibold">{d.label}</span>
                  <span className="text-rose-400 font-bold tabular-nums">
                    -{Math.round(d.severity * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          disabled={item.inspected || cash < inspectCost}
          onClick={onInspect}
          className="py-3 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>{item.inspected ? 'Проверено' : `Осмотр (${formatRub(inspectCost)})`}</span>
        </button>
        <button
          type="button"
          onClick={onHaggle}
          className="py-3 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <HandCoins className="w-4 h-4" />
          <span>ТОРГОВАТЬСЯ</span>
        </button>
        <button
          type="button"
          disabled={cash < item.askPrice}
          onClick={onBuyNow}
          className="py-3 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
        >
          Купить сразу
        </button>
      </div>
    </div>
  );
};
