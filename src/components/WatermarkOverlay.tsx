import React from 'react';
import { APP_LOGO_PATH, CONTACT_PHONE } from '../lib/firebase';

interface WatermarkOverlayProps {
  active: boolean;
}

/**
 * Non-interactive tiled + centered shop logo watermark overlay for live preview panes
 * shown when the user does not have an active subscription ID.
 */
export function WatermarkOverlay({ active }: WatermarkOverlayProps) {
  if (!active) return null;

  return (
    <div
      className="absolute inset-0 pointer-events-none select-none overflow-hidden flex items-center justify-center z-10"
      aria-hidden="true"
    >
      {/* Tiled diagonal grid */}
      <div className="absolute -inset-24 grid grid-cols-3 gap-8 -rotate-24 items-center justify-items-center opacity-25">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <img
              src={APP_LOGO_PATH}
              alt=""
              draggable={false}
              className="w-16 h-16 object-contain rounded-full"
            />
            <span className="text-[10px] font-bold text-slate-900 bg-white/70 px-1.5 py-0.5 rounded whitespace-nowrap font-mono">
              Internetzone · {CONTACT_PHONE}
            </span>
          </div>
        ))}
      </div>

      {/* Prominent center shop logo stamp */}
      <div className="relative flex flex-col items-center gap-1 opacity-45">
        <img
          src={APP_LOGO_PATH}
          alt=""
          draggable={false}
          className="w-28 h-28 sm:w-36 sm:h-36 object-contain rounded-full drop-shadow"
        />
        <span className="text-xs font-bold text-slate-900 bg-white/85 px-2.5 py-0.5 rounded-md border border-slate-300 font-mono">
          Internetzone · {CONTACT_PHONE}
        </span>
      </div>
    </div>
  );
}
