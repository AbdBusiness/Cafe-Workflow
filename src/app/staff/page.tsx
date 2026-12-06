import { getSession } from '@/lib/auth';
import { getPrimaryTenant } from '@/lib/tenant';
import { fetchActiveStaffOrders } from '@/lib/orders';
import { StaffKdsClient } from '@/components/StaffKdsClient';

export const dynamic = 'force-dynamic';

export default async function StaffPage() {
  const [session, tenant] = await Promise.all([getSession(), getPrimaryTenant()]);
  if (!tenant) {
    return <div className="p-8 text-center">Cafe not initialized.</div>;
  }

  const initialOrders = session ? await fetchActiveStaffOrders(session.tenantId) : [];

  return (
    <StaffKdsClient
      initialAuthed={Boolean(session)}
      initialOrders={initialOrders}
      cafeName={tenant.name}
    />
  );
}
