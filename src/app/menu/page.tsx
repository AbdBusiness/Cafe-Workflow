import { getPrimaryTenant, getTenantMenu } from '@/lib/tenant';
import { CustomerMenuClient } from '@/components/CustomerMenuClient';

export const dynamic = 'force-dynamic';

export default async function BrowseMenuPage() {
  const tenant = await getPrimaryTenant();
  if (!tenant) {
    return <div className="p-8 text-center">Cafe not initialized.</div>;
  }
  const menu = await getTenantMenu(tenant.id);
  return <CustomerMenuClient tenant={tenant} menu={menu} tableLabel={null} tableToken={null} />;
}
