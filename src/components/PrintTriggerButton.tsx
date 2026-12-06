'use client';

export function PrintTriggerButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-[44px] rounded-full bg-[#1C1917] px-6 text-sm font-bold text-[#FAF7F2] hover:bg-[#9A5B13]"
    >
      Print A6 Table Standee
    </button>
  );
}
