import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { getSession } from '@/lib/auth';
import { query } from '@/lib/db';
import { PrintTriggerButton } from '@/components/PrintTriggerButton';

export const dynamic = 'force-dynamic';

export default async function PrintTableCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession('owner');
  if (!session) redirect('/admin');

  const { id } = await params;
  const rows = await query<{
    table_label: string;
    table_token: string;
    cafe_name: string;
  }>(
    `SELECT t.table_label, t.table_token, c.name AS cafe_name
     FROM cafe_tables t
     JOIN tenants c ON c.id = t.tenant_id
     WHERE t.id = $1 AND t.tenant_id = $2`,
    [id, session.tenantId]
  );

  if (!rows[0]) {
    return <div className="p-8 text-center">Table not found.</div>;
  }

  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') || hdrs.get('host') || 'localhost:3000';
  const proto = hdrs.get('x-forwarded-proto') || 'http';
  const tableUrl = `${proto}://${host}/m/${rows[0].table_token}`;
  const qrDataUrl = await QRCode.toDataURL(tableUrl, { width: 320, margin: 2 });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] p-6 print:min-h-0 print:bg-white print:p-0">
      <style>{`
        @page {
          size: A6 portrait;
          margin: 8mm;
        }
      `}</style>

      <div className="no-print mb-5 flex flex-wrap items-center gap-3">
        <Link
          href="/admin"
          className="inline-flex min-h-[44px] items-center rounded-full border border-[#E7E0D6] bg-white px-5 text-sm font-semibold text-[#1C1917] hover:bg-[#F3EDE3]"
        >
          &larr; Back to Owner Console
        </Link>
        <PrintTriggerButton />
      </div>

      {/* Editorial Atelier Printable A6 Standee */}
      <div className="w-[360px] rounded-[28px] border-2 border-[#1C1917] bg-white p-8 text-center text-[#1C1917] shadow-lg print:w-full print:shadow-none">
        <div className="font-script text-2xl text-[#9A5B13]">Scan to order &amp; savor</div>
        <h1 className="font-display mt-1 text-3xl font-semibold uppercase tracking-tight">
          {rows[0].cafe_name}
        </h1>
        <div className="num mt-3 inline-block rounded-full bg-[#1C1917] px-5 py-1.5 text-sm font-semibold text-[#FAF7F2]">
          {rows[0].table_label}
        </div>
        <img
          src={qrDataUrl}
          alt={`QR code for ${rows[0].table_label}`}
          className="mx-auto my-6 h-60 w-60 rounded-2xl border border-[#E7E0D6] bg-white p-2"
        />
        <p className="text-sm font-semibold text-[#1C1917]">
          1. Scan QR &bull; 2. Choose Dishes &bull; 3. Pay UPI or Counter
        </p>
        <p className="mt-1.5 text-xs text-[#57534E]">No app download required</p>
      </div>
    </main>
  );
}
