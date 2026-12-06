import { getSession } from '@/lib/auth';
import { getPrimaryTenant } from '@/lib/tenant';
import { fetchActiveStaffOrders, fetchTableOccupancy } from '@/lib/orders';
import { StaffKdsClient } from '@/components/StaffKdsClient';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  const [session, tenant] = await Promise.all([getSession(), getPrimaryTenant()]);
  if (!tenant) {
    return <div className="p-8 text-center">Cafe not initialized.</div>;
  }

  const [initialOrders, initialTables] = session
    ? await Promise.all([
        fetchActiveStaffOrders(session.tenantId),
        fetchTableOccupancy(session.tenantId),
      ])
    : [[], []];

  return (
    <StaffKdsClient
      surface="staff"
      initialAuthed={Boolean(session)}
      initialOrders={initialOrders}
      initialTables={initialTables}
      cafeName={tenant.name}
    />
  );
}
