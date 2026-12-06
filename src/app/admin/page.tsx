import { getSession } from '@/lib/auth';
import { OwnerAdminClient } from '@/components/OwnerAdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const session = await getSession('owner');
  const showDemoHint = process.env.NODE_ENV !== 'production';
  return <OwnerAdminClient initialAuthed={Boolean(session)} showDemoHint={showDemoHint} />;
}
