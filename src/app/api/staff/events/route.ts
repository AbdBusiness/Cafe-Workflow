import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { createTenantSseResponse } from '@/lib/sse';
import { fetchActiveStaffOrders, fetchTableOccupancy } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return createTenantSseResponse({
    tenantId: session.tenantId,
    signal: req.signal,
    onEventData: async () => {
      const [orders, tables] = await Promise.all([
        fetchActiveStaffOrders(session.tenantId),
        fetchTableOccupancy(session.tenantId),
      ]);
      return { orders, tables };
    },
  });
}
