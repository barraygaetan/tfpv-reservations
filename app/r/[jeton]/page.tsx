import { notFound } from 'next/navigation';
import { destinataireParJeton } from '@/lib/auth';
import ClientApp from '@/components/client/ClientApp';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ jeton: string }> }) {
  const d = await destinataireParJeton((await params).jeton);
  return { title: d ? `Réservation ${d.nom.toUpperCase()}` : 'Lien invalide' };
}

export default async function PageMurisserie({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const d = await destinataireParJeton(jeton);
  if (!d) notFound();
  return <ClientApp jeton={jeton} nom={d.nom} />;
}
