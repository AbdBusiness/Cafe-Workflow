import Link from 'next/link';
import { resolveTableByToken, getTenantMenu } from '@/lib/tenant';
import { CustomerMenuClient } from '@/components/CustomerMenuClient';

export const dynamic = 'force-dynamic';

export default async function TableMenuPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await resolveTableByToken(token);

  if (!resolved) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center bg-[#FAF7F2] p-6 text-center text-[#1C1917]">
        <div className="rounded-3xl border border-[#FCA5A5] bg-white p-7 shadow-sm">
          <h1 className="font-display text-xl font-semibold text-[#991B1B]">Table QR Expired or Invalid</h1>
          <p className="mt-2 text-sm text-[#57534E]">
            This QR code is no longer active. Please scan the current QR standee on your table or ask staff for help.
          </p>
          <Link
            href="/menu"
            className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-[#1C1917] px-6 text-sm font-bold text-[#FAF7F2]"
          >
            Browse Menu Only
          </Link>
        </div>
      </main>
    );
  }

  const menu = await getTenantMenu(resolved.tenant.id);
  return (
    <CustomerMenuClient
      tenant={resolved.tenant}
      menu={menu}
      tableLabel={resolved.table.table_label}
      tableToken={resolved.table.table_token}
    />
  );
}
