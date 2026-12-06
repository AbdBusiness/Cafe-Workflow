import React from 'react';

export function FssaiMark({ flag }: { flag: 'veg' | 'non_veg' | 'egg' }) {
  if (flag === 'veg') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#166534]">
        <span
          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] border-[#166534]"
          aria-hidden="true"
        >
          <svg width="8" height="8" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="3" fill="currentColor" />
          </svg>
        </span>
        Veg
      </span>
    );
  }

  if (flag === 'egg') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#B45309]">
        <span
          className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] border-[#B45309]"
          aria-hidden="true"
        >
          <svg width="8" height="8" viewBox="0 0 8 8">
            <circle cx="4" cy="4" r="3" fill="currentColor" />
          </svg>
        </span>
        Egg
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#991B1B]">
      <span
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-[1.5px] border-[#991B1B]"
        aria-hidden="true"
      >
        <svg width="8" height="8" viewBox="0 0 8 8">
          <polygon points="4,1 7,7 1,7" fill="currentColor" />
        </svg>
      </span>
      Non-Veg
    </span>
  );
}
