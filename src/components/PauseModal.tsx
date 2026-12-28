import React from 'react';
import { Play, RotateCcw, Save, Home } from 'lucide-react';
import { formatRub } from '../game/economy';
import { GameSaveData, GraphicsQuality } from '../game/types';

interface PauseModalProps {
  save: GameSaveData;
  netWorth: number;
  fps: number;
  onResume: () => void;
  onSaveNow: () => void;
  onSetGraphics: (q: GraphicsQuality) => void;
  onSetMobileControls: (m: 'auto' | 'on' | 'off') => void;
  onRestartNew: () => void;
  onBackToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  save,
  netWorth,
  fps,
  onResume,
  onSaveNow,
  onSetGraphics,
  onSetMobileControls,
  onRestartNew,
  onBackToTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 12, 16, 0.72)' }}
      role="dialog"
      aria-label="Пауза"
    >
      <div
        className="w-full max-w-md rounded-xl border border-white/15 p-5 shadow-2xl"
        style={{ backgroundColor: 'rgba(22, 26, 33, 0.98)' }}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-black text-2xl text-white tracking-tight">ПАУЗА</h2>
          <span className="text-xs font-bold text-slate-400 tabular-nums">{fps} FPS</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <div className="rounded-lg bg-slate-900/80 border border-white/10 p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400">Капитал</div>
            <div className="text-sm font-extrabold text-amber-400 tabular-nums">{formatRub(netWorth)}</div>
          </div>
          <div className="rounded-lg bg-slate-900/80 border border-white/10 p-3">
            <div className="text-[10px] uppercase font-bold text-slate-400">Сделки / Прибыль</div>
            <div className="text-sm font-extrabold text-emerald-400 tabular-nums">
              {save.dealsCompleted} · {formatRub(save.totalProfit)}
            </div>
          </div>
        </div>

        <div className="space-y-3 mb-5">
          <div>
            <div className="text-xs font-bold text-slate-300 mb-1.5">Качество графики (оптимизация)</div>
            <div className="grid grid-cols-4 gap-1.5">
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
                  className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                    save.settings.graphicsQuality === q
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-800 text-slate-200 border-white/10 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-300 mb-1.5">Управление для телефона</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['auto', 'Авто'],
                  ['on', 'Вкл'],
                  ['off', 'Выкл'],
                ] as ['auto' | 'on' | 'off', string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSetMobileControls(m)}
                  className={`py-1.5 rounded text-xs font-bold cursor-pointer border ${
                    save.settings.mobileControls === m
                      ? 'bg-sky-500 text-slate-950 border-sky-400'
                      : 'bg-slate-800 text-slate-200 border-white/10 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            ПРОДОЛЖИТЬ
          </button>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={onSaveNow}
              className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Сохр.
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Меню
            </button>
            <button
              type="button"
              onClick={onRestartNew}
              className="py-2.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 text-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 border border-rose-500/30 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Сброс
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
