import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Réservations TFPV',
  description: 'Réservation des ordres de chargement — Transit Fruits Port-Vendres',
  robots: { index: false, follow: false }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
