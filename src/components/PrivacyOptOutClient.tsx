'use client';

import React, { useState } from 'react';

type PrivacyAction = 'withdraw_cafe' | 'withdraw_platform' | 'withdraw_all' | 'delete_profile';

export function PrivacyOptOutClient() {
  const [phone, setPhone] = useState('');
  const [action, setAction] = useState<PrivacyAction>('withdraw_all');
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setResultMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/privacy/opt-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, action }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not process privacy request.');
      } else {
        setResultMsg(data.message || 'Preference updated cleanly.');
        setPhone('');
      }
    } catch {
      setErrorMsg('Network error. Please retry.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submitRequest} className="space-y-4 rounded-[22px] border border-[#E7E0D6] bg-white p-5">
      <div>
        <h2 className="font-display text-lg font-semibold text-[#1C1917]">
          Withdraw Consent or Erase Contact Details
        </h2>
        <p className="mt-1 text-xs text-[#57534E]">
          Under Section 6(4) &amp; Section 12 of the DPDP Act, 2023, withdrawing consent or requesting erasure is immediate.
        </p>
      </div>

      <label className="block text-xs font-semibold text-[#57534E]">
        Phone / WhatsApp Number
        <input
          type="tel"
          required
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+91 98XXXXXXXX"
          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm text-[#1C1917]"
        />
      </label>

      <label className="block text-xs font-semibold text-[#57534E]">
        Action
        <select
          value={action}
          onChange={(e) => setAction(e.target.value as PrivacyAction)}
          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E7E0D6] bg-[#FAF7F2] px-3.5 text-sm font-semibold text-[#1C1917]"
        >
          <option value="withdraw_all">Unsubscribe from ALL Promotional WhatsApp &amp; Dine Club Offers</option>
          <option value="withdraw_cafe">Unsubscribe only from Cafe WhatsApp Offers</option>
          <option value="withdraw_platform">Unsubscribe only from TheABDTech Dine Club Network</option>
          <option value="delete_profile">Erase my CRM Profile &amp; Order Contact Details</option>
        </select>
      </label>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-[#FCA5A5] bg-[#FEE2E2] px-3 py-2 text-xs font-bold text-[#991B1B]">
          {errorMsg}
        </div>
      )}
      {resultMsg && (
        <div role="status" className="rounded-xl border border-[#86EFAC] bg-[#DCFCE7] px-3 py-2 text-xs font-bold text-[#166534]">
          {resultMsg}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="min-h-[44px] rounded-full bg-[#1C1917] px-5 text-xs font-bold text-white hover:bg-[#9A5B13] disabled:opacity-60"
      >
        {submitting ? 'Updating...' : 'Apply Privacy Preference'}
      </button>
    </form>
  );
}
