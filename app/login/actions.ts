'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { DEV } from '@/lib/auth';

/** Développement local uniquement : connexion sans mot de passe avec DEV_LOGIN_EMAIL. */
export async function connexionDev() {
  if (!DEV) return;
  (await cookies()).set('dev_login', '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/admin');
}
