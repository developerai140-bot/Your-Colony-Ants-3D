import React, { useState } from 'react';
import { Award, Briefcase, Download, HandCoins, Upload, Users, Wrench, X } from 'lucide-react';
import { BUSINESS_DEFS, SKILLS, STAFF_DEFS } from '../game/catalog';
import {
  computeNetWorth,
  formatRub,
  getBusinessUpgradePrice,
  getDailyFinanceSummary,
  getItemRepairCost,
  getItemTrueValue,
  getSellPriceBonus,
  upgradeSkillCost,
} from '../game/economy';
import {
  BusinessId,
  GameSaveData,
  GraphicsQuality,
  SkillId,
  StaffRoleId,
} from '../game/types';

export type BusinessTab = 'skills' | 'staff' | 'business' | 'portfolio' | 'settings';

interface BusinessModalProps {
  save: GameSaveData;
  initialTab: BusinessTab;
  onClose: () => void;
  onUpgradeSkill: (skillId: SkillId) => void;
  onHireStaff: (roleId: StaffRoleId) => void;
  onFireStaff: (staffId: string) => void;
  onBuyBusiness: (id: BusinessId) => void;
  onRepairItem: (itemId: string) => void;
  onSellItem: (itemId: string) => void;
  onNextDay: () => void;
  onSetGraphics: (q: GraphicsQuality) => void;
  onSetMobileControls: (m: 'auto' | 'on' | 'off') => void;
  onExportSave: () => void;
  onImportSave: (json: string) => void;
}

export const BusinessModal: React.FC<BusinessModalProps> = ({
  save,
  initialTab,
  onClose,
  onUpgradeSkill,
  onHireStaff,
  onFireStaff,
  onBuyBusiness,
  onRepairItem,
  onSellItem,
  onNextDay,
  onSetGraphics,
  onSetMobileControls,
  onExportSave,
  onImportSave,
}) => {
  const [tab, setTab] = useState<BusinessTab>(initialTab);
  const [importText, setImportText] = useState('');

  const summary = getDailyFinanceSummary(save);
  const netWorth = computeNetWorth(save);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.72)' }}
      role="dialog"
      aria-label="Офис, навыки и бизнес"
    >
      <div
        className="w-full max-w-4xl h-[90vh] sm:h-[84vh] rounded-xl border border-white/15 flex flex-col overflow-hidden shadow-2xl"
        style={{ backgroundColor: 'rgba(20, 24, 31, 0.98)' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/10 bg-slate-900/90">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ['skills', `Навыки${save.skillPoints > 0 ? ` (+${save.skillPoints})` : ''}`],
                ['staff', `Персонал (${save.staff.length})`],
                ['business', 'Бизнес'],
                ['portfolio', `Портфель (${save.ownedItems.length})`],
                ['settings', 'Настройки'],
              ] as [BusinessTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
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
            <div className="text-right">
              <div className="text-[10px] uppercase font-bold text-slate-400">Капитал</div>
              <div className="text-sm font-display font-extrabold text-amber-400 tabular-nums">
                {formatRub(netWorth)}
              </div>
            </div>
            <button
              type="button"
              aria-label="Закрыть офис"
              onClick={onClose}
              className="w-8 h-8 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Daily cashflow bar */}
        <div className="px-4 py-2 bg-slate-950/60 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap gap-4 tabular-nums">
            <span className="text-emerald-400 font-bold">
              Бизнес: +{formatRub(summary.businessIncome)}/день
            </span>
            <span className="text-violet-400 font-bold">
              Аренда: +{formatRub(summary.rentIncome)}/день
            </span>
            <span className="text-rose-400 font-bold">
              Зарплаты: -{formatRub(summary.staffSalary)}/день
            </span>
          </div>
          <button
            type="button"
            onClick={onNextDay}
            className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
          >
            Следующий день ({formatRub(summary.netPerDay)})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto perekup-scroll p-4">
          {tab === 'skills' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-lg bg-amber-950/35 border border-amber-500/35">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                  <Award className="w-5 h-5 text-amber-400" />
                  <span>Уровень {save.level} · Свободные очки прокачки:</span>
                </div>
                <span className="text-xl font-display font-black text-amber-400 tabular-nums">
                  {save.skillPoints}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SKILLS.map((sk) => {
                  const lvl = save.skills[sk.id] ?? 0;
                  const cost = upgradeSkillCost(sk.id, lvl);
                  return (
                    <div
                      key={sk.id}
                      className="p-3.5 rounded-lg bg-slate-900 border border-white/10 flex flex-col justify-between gap-2.5"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-white text-sm">{sk.name}</h4>
                          <span className="text-xs font-extrabold text-amber-400 tabular-nums">
                            {lvl} / {sk.maxLevel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{sk.shortDesc}</p>
                        <div className="mt-2 flex gap-1">
                          {Array.from({ length: sk.maxLevel }).map((_, i) => (
                            <div
                              key={i}
                              className={`h-1.5 flex-1 rounded ${i < lvl ? 'bg-amber-500' : 'bg-slate-700'}`}
                            />
                          ))}
                        </div>
                        {lvl < sk.maxLevel && (
                          <div className="text-[11px] text-emerald-300 mt-1.5">
                            Следующий ур.: {sk.levelBenefits[lvl]}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={cost === null || save.skillPoints < cost}
                        onClick={() => onUpgradeSkill(sk.id)}
                        className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-35 text-slate-950 font-display font-extrabold text-xs cursor-pointer"
                      >
                        {cost === null ? 'Максимальный уровень' : `Улучшить (${cost} очк.)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {STAFF_DEFS.map((st) => (
                  <div key={st.id} className="p-3.5 rounded-lg bg-slate-900 border border-white/10 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-sm flex items-center gap-1.5">
                          <Users className="w-4 h-4 text-sky-400" />
                          {st.name}
                        </span>
                        <span className="text-xs font-bold text-rose-400 tabular-nums">
                          {formatRub(st.salaryPerDay)}/день
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{st.description}</p>
                      <div className="text-[11px] font-bold text-emerald-400 mt-1">{st.bonusLabel}</div>
                    </div>
                    <button
                      type="button"
                      disabled={save.cash < st.hireCost}
                      onClick={() => onHireStaff(st.id)}
                      className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Нанять ({formatRub(st.hireCost)})
                    </button>
                  </div>
                ))}
              </div>

              {save.staff.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-slate-400 mb-2">Ваша команда</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {save.staff.map((emp) => {
                      const def = STAFF_DEFS.find((d) => d.id === emp.roleId);
                      return (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/80 border border-white/10 text-xs"
                        >
                          <div>
                            <div className="font-bold text-white">
                              {emp.name} — {def?.name}
                            </div>
                            <div className="text-slate-400 tabular-nums">
                              С дня {emp.hiredDay} · {formatRub(def?.salaryPerDay ?? 0)}/день
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onFireStaff(emp.id)}
                            className="px-2.5 py-1 rounded bg-rose-900/70 hover:bg-rose-800 text-rose-200 font-bold cursor-pointer"
                          >
                            Уволить
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'business' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {BUSINESS_DEFS.map((biz) => {
                const owned = save.businesses.find((b) => b.id === biz.id);
                const level = owned?.level ?? 0;
                const price = getBusinessUpgradePrice(biz.id, level);
                const income =
                  level > 0 ? Math.round(biz.baseIncomePerDay * (1 + (level - 1) * 0.45)) : biz.baseIncomePerDay;
                return (
                  <div
                    key={biz.id}
                    className={`p-3.5 rounded-lg border flex flex-col justify-between gap-2.5 ${
                      level > 0 ? 'bg-slate-800/80 border-emerald-500/40' : 'bg-slate-900 border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-sm flex items-center gap-1.5">
                          <Briefcase className="w-4 h-4 text-amber-400" />
                          {biz.name}
                        </span>
                        <span className="text-xs font-extrabold text-amber-400 tabular-nums">
                          Ур. {level}/{biz.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{biz.description}</p>
                      <div className="mt-1.5 text-xs font-bold text-emerald-400 tabular-nums">
                        Доход: +{formatRub(income)}/день
                      </div>
                      <div className="text-[11px] text-sky-300 mt-0.5">{biz.bonusText}</div>
                    </div>
                    <button
                      type="button"
                      disabled={level >= biz.maxLevel || save.cash < price}
                      onClick={() => onBuyBusiness(biz.id)}
                      className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {level >= biz.maxLevel
                        ? 'Максимум'
                        : level === 0
                          ? `Купить (${formatRub(price)})`
                          : `Улучшить (${formatRub(price)})`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'portfolio' && (
            <div>
              {save.ownedItems.length === 0 ? (
                <div className="text-center py-12 text-slate-400 text-sm">
                  У вас пока нет гаджетов, комплектующих или недвижимости. Посетите рынок «Техника» или «Дома»!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {save.ownedItems.map((item) => {
                    const hasService = save.businesses.some((b) => b.id === 'service');
                    const fixCost = getItemRepairCost(item, save.skills.mechanic, hasService);
                    const estSell = Math.round(
                      getItemTrueValue(item, save.trends) * (1 + getSellPriceBonus(save, item.category)),
                    );
                    const canFix = item.defects.length > 0 && !item.renovated;
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-lg bg-slate-900 border border-white/10 flex flex-col justify-between gap-2.5"
                      >
                        <div>
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <div className="font-bold text-white text-sm">{item.name}</div>
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                Куплено: {formatRub(item.purchasePrice ?? item.baseMarketPrice)}
                              </div>
                            </div>
                            <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                              ~{formatRub(estSell)}
                            </span>
                          </div>
                          {item.category === 'property' && item.dailyRent && (
                            <div className="text-[11px] font-bold text-violet-300 mt-1 tabular-nums">
                              Аренда: +{formatRub(Math.round(item.dailyRent * (item.renovated ? 1.25 : 1)))}/день
                            </div>
                          )}
                          {canFix && (
                            <div className="text-[11px] text-rose-400 mt-1">
                              Дефекты: {item.defects.map((d) => d.label).join(', ')}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          {canFix && (
                            <button
                              type="button"
                              disabled={save.cash < fixCost}
                              onClick={() => onRepairItem(item.id)}
                              className="flex-1 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              <span>{item.category === 'property' ? 'Ремонт' : 'Восст.'} ({formatRub(fixCost)})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSellItem(item.id)}
                            className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <HandCoins className="w-3.5 h-3.5" />
                            <span>Продать</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="max-w-xl space-y-5">
              <div>
                <h4 className="text-sm font-bold text-white mb-2">Оптимизация и графика</h4>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      ['auto', 'Авто'],
                      ['low', 'Низкое'],
                      ['medium', 'Среднее'],
                      ['high', 'Высокое'],
                    ] as [GraphicsQuality, string][]
                  ).map(([q, label]) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSetGraphics(q)}
                      className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                        save.settings.graphicsQuality === q
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-900 text-slate-300 border-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-white mb-2">Мобильное управление (экранные педали)</h4>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['auto', 'Авто'],
                      ['on', 'Всегда вкл'],
                      ['off', 'Выкл'],
                    ] as ['auto' | 'on' | 'off', string][]
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => onSetMobileControls(m)}
                      className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                        save.settings.mobileControls === m
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-900 text-slate-300 border-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg bg-slate-900 border border-white/10 p-3.5 space-y-2.5">
                <h4 className="text-sm font-bold text-white">Резервное копирование сохранения</h4>
                <button
                  type="button"
                  onClick={onExportSave}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 border border-white/15 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Скачать сохранение (.json)
                </button>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Вставьте JSON сохранения..."
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={!importText.trim()}
                    onClick={() => {
                      onImportSave(importText);
                      setImportText('');
                    }}
                    className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Загрузить
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
