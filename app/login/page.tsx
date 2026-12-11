import { Filigrane } from '@/components/Entete';
import FormConnexion from './FormConnexion';

export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  return (
    <main className="login">
      <Filigrane dessin="bananier" />
      <FormConnexion erreur={erreur} dev={process.env.NEXT_PUBLIC_DEV_LOGIN === '1'} />
    </main>
  );
}
