import React from 'react';

interface TitleScreenProps {
  hasExistingSave: boolean;
  onStartNew: () => void;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasExistingSave,
  onStartNew,
  onContinue,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10 md:p-14"
      style={{
        pointerEvents: 'none',
        background:
          'linear-gradient(95deg, rgba(17,22,30,0.82) 0%, rgba(17,22,30,0.48) 38%, rgba(17,22,30,0.0) 68%)',
      }}
    >
      <div className="flex-1 flex flex-col justify-center max-w-md" style={{ pointerEvents: 'auto' }}>
        {/* Bespoke inline SVG Title Lockup — garage emblem plaque aesthetic */}
        <svg
          viewBox="0 0 380 124"
          className="w-72 sm:w-88 md:w-[370px] h-auto mb-6 select-none"
          role="img"
          aria-label="Перекуп 3D"
        >
          {/* Metallic angled backing plate */}
          <polygon points="8,14 366,6 354,108 2,116" fill="#181c24" stroke="#f59e0b" strokeWidth="3.5" />
          {/* Hazard accent bar */}
          <polygon points="16,22 30,22 20,108 8,108" fill="#f59e0b" />
          {/* Key & tachometer silhouette accent */}
          <circle cx="322" cy="58" r="24" fill="none" stroke="#f59e0b" strokeWidth="3" strokeDasharray="10 6" opacity="0.7" />
          <path d="M322 58 L335 44" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="322" cy="58" r="4" fill="#f59e0b" />
          {/* Main Display Title */}
          <text
            x="44"
            y="72"
            fill="#f8fafc"
            fontSize="48"
            fontWeight="900"
            fontFamily="Montserrat, Arial Black, sans-serif"
            letterSpacing="-1"
          >
            ПЕРЕКУП
          </text>
          {/* 3D Badge */}
          <rect x="256" y="42" width="46" height="32" rx="4" fill="#f59e0b" />
          <text
            x="279"
            y="65"
            textAnchor="middle"
            fill="#14181f"
            fontSize="21"
            fontWeight="900"
            fontFamily="Montserrat, Arial Black, sans-serif"
          >
            3D
          </text>
          <text
            x="46"
            y="98"
            fill="#cbd5e1"
            fontSize="13"
            fontWeight="700"
            fontFamily="Inter, Arial, sans-serif"
            letterSpacing="2.4"
          >
            АВТО · ГАДЖЕТЫ · НЕДВИЖИМОСТЬ
          </text>
        </svg>

        <div className="flex flex-col sm:flex-row gap-3">
          {hasExistingSave ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onContinue}
                className="px-8 py-3.5 rounded-md font-display font-extrabold text-base tracking-wide text-slate-950 bg-amber-500 hover:bg-amber-400 active:scale-95 transition-transform shadow-lg cursor-pointer"
              >
                ПРОДОЛЖИТЬ
              </button>
              <button
                type="button"
                onClick={onStartNew}
                className="px-6 py-3.5 rounded-md font-semibold text-sm tracking-wide text-slate-100 bg-slate-900/90 hover:bg-slate-800 border border-white/20 active:scale-95 transition-transform cursor-pointer"
              >
                Новая игра
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="px-10 py-3.5 rounded-md font-display font-extrabold text-lg tracking-wide text-slate-950 bg-amber-500 hover:bg-amber-400 active:scale-95 transition-transform shadow-lg cursor-pointer w-fit"
            >
              ИГРАТЬ
            </button>
          )}
        </div>
      </div>

      {/* Single flat, borderless control hint line in safe bottom margin */}
      <div className="text-xs sm:text-sm font-medium text-slate-200/90 tracking-wide">
        WASD / Стрелки — вождение · Пробел — ручник · E — открыть точку · C — камера · Esc — пауза
      </div>
    </div>
  );
};
