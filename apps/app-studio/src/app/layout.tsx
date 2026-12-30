import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kete Studio',
  description: 'App Store and Play Store asset creator for Kete',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
