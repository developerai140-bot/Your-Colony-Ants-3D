import React from 'react';
import { Briefcase, Camera, Pause, Volume2, VolumeX, Wrench, Car, Cpu, Home } from 'lucide-react';
import { formatCompactRub, getXpForNextLevel } from '../game/economy';
import { GameSaveData, HudSnapshot, ZoneId } from '../game/types';
import { WORLD_ZONES } from '../game/world';

interface HudOverlayProps {
  save: GameSaveData;
  hud: HudSnapshot;
  muted: boolean;
  onInteract: (zoneId: ZoneId, carId: string | null) => void;
  onOpenBusiness: (tab: 'skills' | 'staff' | 'business' | 'portfolio' | 'settings') => void;
  onOpenGarage: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onTeleport: (zoneId: ZoneId) => void;
  hideQuickDock?: boolean;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  save,
  hud,
  muted,
  onInteract,
  onOpenBusiness,
  onOpenGarage,
  onTogglePause,
  onToggleMute,
  onCycleCamera,
  onTeleport,
  hideQuickDock = false,
}) => {
  const nextXp = getXpForNextLevel(save.level);
  const xpPct = Math.min(100, Math.round((save.xp / nextXp) * 100));

  // Minimap coordinate mapping (-65..65 -> 0..100)
  const mapCoord = (v: number) => Math.max(4, Math.min(96, 50 + (v / 148) * 100));
  const px = mapCoord(hud.playerX);
  const pz = mapCoord(hud.playerZ);
  // heading=PI means facing -Z (up on minimap)
  const arrowDeg = (hud.playerHeading * 180) / Math.PI;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* TOP ROW: Compact perimeter clusters */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Cash / Level / Day garage plate */}
        <div
          className="rounded-lg px-3.5 py-2 border border-white/15 shadow-lg pointer-events-auto"
          style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
        >
          <div className="flex items-baseline gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Баланс</div>
              <div className="text-base sm:text-2xl font-display font-extrabold text-white tabular-nums leading-tight whitespace-nowrap">
                {formatCompactRub(save.cash)}
              </div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 whitespace-nowrap">День {save.day}</div>
              <div className="text-xs sm:text-sm font-bold text-slate-100 tabular-nums leading-tight whitespace-nowrap">
                Ур. {save.level}
                {save.skillPoints > 0 && (
                  <span className="ml-1 px-1 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-extrabold">
                    +{save.skillPoints}
                  </span>
                )}
              </div>
            </div>
          </div>
          {/* XP bar */}
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${xpPct}%` }}
            />
          </div>
          {/* Day progress micro-bar */}
          <div className="mt-1 h-0.5 w-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-sky-400"
              style={{ width: `${Math.round(hud.dayProgress * 100)}%` }}
            />
          </div>
        </div>

        {/* Top-Right: Utility Icon Buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Открыть навыки и бизнес"
            title="Бизнес, навыки, портфель"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenBusiness(save.skillPoints > 0 ? 'skills' : 'portfolio');
            }}
            className="h-10 px-3 rounded-lg border border-amber-500/50 text-amber-300 hover:bg-amber-500/20 flex items-center gap-1.5 text-xs font-bold cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
          >
            <Briefcase className="w-4 h-4" />
            <span className="hidden sm:inline">ОФИС</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Сменить камеру"
            title="Камера [C]"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            className="w-10 h-10 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Включить звук' : 'Выключить звук'}
            title="Звук [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Пауза"
            title="Пауза [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="w-10 h-10 rounded-lg border border-white/15 text-slate-200 hover:bg-white/10 flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* BOTTOM ROW: Minimap (left), Zone Prompt / Quick Dock (center), Speedometer (right) */}
      <div className="flex items-end justify-between gap-2">
        {/* Bottom-Left: Compact real-world Minimap */}
        <div
          className="hidden sm:block w-28 h-28 md:w-32 md:h-32 rounded-lg border border-white/20 p-1 relative overflow-hidden shadow-lg pointer-events-auto"
          style={{ backgroundColor: 'rgba(20, 24, 30, 0.88)' }}
          aria-label="Миникарта"
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            {/* Background grass */}
            <rect width="100" height="100" fill="#2c3829" rx="4" />
            {/* Roads matching world.ts */}
            <rect x="46" y="8" width="8" height="74" fill="#47505c" />
            <rect x="20" y="47" width="60" height="8" fill="#47505c" />
            <rect x="20" y="23" width="60" height="7" fill="#47505c" />
            <rect x="20" y="72" width="60" height="8" fill="#47505c" />
            {/* Zone dots */}
            {WORLD_ZONES.map((z) => (
              <circle
                key={z.id}
                cx={mapCoord(z.x)}
                cy={mapCoord(z.z)}
                r="4.2"
                fill={z.color}
                stroke="#0f172a"
                strokeWidth="1"
              />
            ))}
            {/* Player arrow */}
            <g transform={`translate(${px}, ${pz}) rotate(${180 - arrowDeg})`}>
              <polygon points="0,-5.5 3.6,4 0,1.8 -3.6,4" fill="#ffffff" stroke="#0f172a" strokeWidth="1" />
            </g>
          </svg>
        </div>

        {/* Bottom-Center: Contextual [E] prompt + compact GPS quick-travel strip */}
        <div className={`flex flex-col items-center gap-2 mx-auto ${hideQuickDock ? 'mb-24' : ''}`}>
          {hud.nearbyZone && (
            <button
              type="button"
              onClick={() => onInteract(hud.nearbyZone!.id, hud.nearbyCarId)}
              className="pointer-events-auto px-5 py-2.5 rounded-lg font-display font-extrabold text-sm text-slate-950 shadow-xl cursor-pointer active:scale-95 transition-transform flex items-center gap-2 whitespace-nowrap"
              style={{ backgroundColor: hud.nearbyZone.color }}
            >
              <span className="px-1.5 py-0.5 rounded bg-slate-950/20 text-xs font-black">
                {hud.nearbyZone.keyHint}
              </span>
              <span>{hud.nearbyZone.name}</span>
            </button>
          )}

          {!hideQuickDock && (
            <div
              className="hidden md:flex items-center gap-1 rounded-lg border border-white/15 p-1 shadow-lg pointer-events-auto"
              style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
            >
              <QuickNavBtn icon={<Wrench className="w-3.5 h-3.5 text-amber-400" />} label="Гараж" onClick={onOpenGarage} />
              <QuickNavBtn
                icon={<Car className="w-3.5 h-3.5 text-emerald-400" />}
                label="Авторынок"
                onClick={() => {
                  onTeleport('car_market');
                  onInteract('car_market', null);
                }}
              />
              <QuickNavBtn
                icon={<Cpu className="w-3.5 h-3.5 text-sky-400" />}
                label="Техника"
                onClick={() => {
                  onTeleport('electronics');
                  onInteract('electronics', null);
                }}
              />
              <QuickNavBtn
                icon={<Home className="w-3.5 h-3.5 text-violet-400" />}
                label="Дома"
                onClick={() => {
                  onTeleport('real_estate');
                  onInteract('real_estate', null);
                }}
              />
              <QuickNavBtn
                icon={<Briefcase className="w-3.5 h-3.5 text-rose-400" />}
                label="Бизнес"
                onClick={() => onOpenBusiness('business')}
              />
            </div>
          )}
        </div>

        {/* Bottom-Right: Digital Speedometer & Gear */}
        <div
          className="hidden sm:flex flex-col items-end rounded-lg border border-white/15 px-3.5 py-2 shadow-lg min-w-[116px]"
          style={{ backgroundColor: 'rgba(20, 23, 29, 0.90)' }}
        >
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-display font-black text-white tabular-nums leading-none">
              {hud.speedKmh}
            </span>
            <span className="text-[10px] font-bold uppercase text-slate-400">км/ч</span>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs font-bold">
            <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-black tabular-nums">
              {hud.gear === -1 ? 'R' : `D${hud.gear}`}
            </span>
            {hud.drifting && (
              <span className="text-orange-400 text-[10px] uppercase tracking-wider font-extrabold">
                Дрифт
              </span>
            )}
          </div>
          {/* RPM mini gauge */}
          <div className="mt-1.5 h-1.5 w-full rounded bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-75"
              style={{
                width: `${Math.min(100, Math.max(8, (hud.rpm / 7000) * 100))}%`,
                backgroundColor: hud.rpm > 5600 ? '#ef4444' : '#f59e0b',
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

const QuickNavBtn: React.FC<{ icon: React.ReactNode; label: string; onClick: () => void }> = ({
  icon,
  label,
  onClick,
}) => (
  <button
    type="button"
    tabIndex={-1}
    onClick={(e) => {
      e.currentTarget.blur();
      onClick();
    }}
    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer transition-colors"
  >
    {icon}
    <span>{label}</span>
  </button>
);
