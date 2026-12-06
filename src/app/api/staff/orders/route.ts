import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { fetchActiveStaffOrders, fetchTableOccupancy } from '@/lib/orders';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const [orders, tables] = await Promise.all([
    fetchActiveStaffOrders(session.tenantId),
    fetchTableOccupancy(session.tenantId),
  ]);
  return NextResponse.json({ orders, tables });
}
