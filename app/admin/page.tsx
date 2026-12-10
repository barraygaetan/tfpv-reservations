import { redirect } from 'next/navigation';
import { utilisateurCourant } from '@/lib/auth';
import AdminApp from '@/components/admin/AdminApp';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const u = await utilisateurCourant();
  if (!u) redirect('/login');
  return <AdminApp role={u.role} nom={u.nom} />;
}
