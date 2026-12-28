import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { VehicleInput } from '../game/physics';

interface MobileControlsProps {
  onChange: (partial: Partial<VehicleInput>) => void;
  visible: boolean;
}

export const MobileControls: React.FC<MobileControlsProps> = ({ onChange, visible }) => {
  if (!visible) return null;

  const btnStyle: React.CSSProperties = {
    backgroundColor: 'rgba(20, 24, 30, 0.78)',
    touchAction: 'none',
  };

  return (
    <div className="fixed inset-x-0 bottom-3 z-15 pointer-events-none flex items-end justify-between px-3">
      {/* Left: Steering pad */}
      <div className="flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          aria-label="Поворот влево"
          style={btnStyle}
          onPointerDown={() => onChange({ steer: -1 })}
          onPointerUp={() => onChange({ steer: 0 })}
          onPointerCancel={() => onChange({ steer: 0 })}
          onPointerLeave={() => onChange({ steer: 0 })}
          className="w-14 h-14 rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-amber-500 active:text-slate-950"
        >
          <ChevronLeft className="w-7 h-7" />
        </button>
        <button
          type="button"
          aria-label="Поворот вправо"
          style={btnStyle}
          onPointerDown={() => onChange({ steer: 1 })}
          onPointerUp={() => onChange({ steer: 0 })}
          onPointerCancel={() => onChange({ steer: 0 })}
          onPointerLeave={() => onChange({ steer: 0 })}
          className="w-14 h-14 rounded-xl border border-white/25 text-white flex items-center justify-center active:bg-amber-500 active:text-slate-950"
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>

      {/* Right: Handbrake, Brake/Reverse, Gas pedals */}
      <div className="flex items-end gap-2 pointer-events-auto">
        <button
          type="button"
          aria-label="Ручник"
          style={btnStyle}
          onPointerDown={() => onChange({ handbrake: true })}
          onPointerUp={() => onChange({ handbrake: false })}
          onPointerCancel={() => onChange({ handbrake: false })}
          onPointerLeave={() => onChange({ handbrake: false })}
          className="w-12 h-12 rounded-xl border border-amber-500/50 text-amber-300 text-xs font-black active:bg-amber-500 active:text-slate-950"
        >
          P
        </button>
        <button
          type="button"
          aria-label="Тормоз и задний ход"
          style={btnStyle}
          onPointerDown={() => onChange({ brake: 1 })}
          onPointerUp={() => onChange({ brake: 0 })}
          onPointerCancel={() => onChange({ brake: 0 })}
          onPointerLeave={() => onChange({ brake: 0 })}
          className="w-14 h-16 rounded-xl border border-rose-500/50 text-rose-300 text-xs font-black active:bg-rose-500 active:text-white"
        >
          ТОРМОЗ
        </button>
        <button
          type="button"
          aria-label="Газ"
          style={btnStyle}
          onPointerDown={() => onChange({ throttle: 1 })}
          onPointerUp={() => onChange({ throttle: 0 })}
          onPointerCancel={() => onChange({ throttle: 0 })}
          onPointerLeave={() => onChange({ throttle: 0 })}
          className="w-16 h-20 rounded-xl border border-emerald-500/60 text-emerald-300 text-sm font-black active:bg-emerald-500 active:text-slate-950"
        >
          ГАЗ
        </button>
      </div>
    </div>
  );
};
