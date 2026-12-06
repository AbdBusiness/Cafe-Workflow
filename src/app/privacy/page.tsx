import Link from 'next/link';
import { getPrimaryTenant } from '@/lib/tenant';
import { PrivacyOptOutClient } from '@/components/PrivacyOptOutClient';

export const dynamic = 'force-dynamic';

export default async function PrivacyPolicyPage() {
  const tenant = await getPrimaryTenant();
  const cafeName = tenant?.name || 'This Cafe';

  return (
    <main className="min-h-screen bg-[#FAF7F2] px-4 py-8 text-[#1C1917]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-script text-xl text-[#9A5B13]">Data &amp; Consent Notice</span>
            <h1 className="font-display text-3xl font-bold uppercase tracking-tight">
              Privacy &amp; Diner Rights
            </h1>
            <p className="text-xs text-[#57534E]">Notice Version: dpdp-2026-v1</p>
          </div>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center rounded-full border border-[#E7E0D6] bg-white px-4 text-xs font-bold hover:bg-[#F3EDE3]"
          >
            &larr; Back to Cafe
          </Link>
        </div>

        <section className="space-y-4 rounded-[22px] border border-[#E7E0D6] bg-white p-6 text-sm leading-relaxed text-[#44403C]">
          <div>
            <h2 className="font-display text-base font-bold uppercase text-[#1C1917]">
              1. Who Processes Your Data (DPDP Act, 2023 Roles)
            </h2>
            <p className="mt-1.5">
              <strong>{cafeName}</strong> acts as the <strong>Data Fiduciary</strong> for your table order,
              kitchen notes, payment status, and—only if you separately opt in—promotional WhatsApp
              updates from {cafeName}. <strong>TheABDTech (Cafe-Workflow)</strong> acts as a technology
              Data Processor hosting those records strictly on behalf of {cafeName}.
            </p>
            <p className="mt-2">
              Separately, if you explicitly check the optional <strong>Dine Club</strong> box,{' '}
              <strong>TheABDTech</strong> acts as an independent Data Fiduciary to share partner-cafe perks.
              Individual cafe owners cannot view or access your Dine Club preference.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold uppercase text-[#1C1917]">
              2. Itemized Data &amp; Purpose
            </h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>
                <strong>Order Items &amp; Table Label:</strong> Required to prepare and deliver your food,
                tracked in real time directly in your browser without requiring WhatsApp.
              </li>
              <li>
                <strong>Optional Name &amp; Phone:</strong> Used for order coordination at your table.
                Promotional messages are sent <em>only</em> if you actively check the consent box and
                remain free to order without checking either box.
              </li>
              <li>
                <strong>Payment Credentials:</strong> Direct UPI links and card-swipe statuses are tracked
                without storing full debit/credit card numbers or CVV.
              </li>
            </ul>
          </div>

          <div>
            <h2 className="font-display text-base font-bold uppercase text-[#1C1917]">
              3. Retention, Opt-Out &amp; Grievance Contact
            </h2>
            <p className="mt-1.5">
              You may withdraw marketing consent or erase personal CRM details anytime using the form
              below, by replying <strong>STOP</strong> on WhatsApp, or by contacting our Grievance Officer
              at <strong>privacy@theabdtech.com</strong>.
            </p>
          </div>
        </section>

        <PrivacyOptOutClient />
      </div>
    </main>
  );
}
