import type { Metadata, Viewport } from 'next';
import {
  Alex_Brush,
  Cormorant_Garamond,
  DM_Sans,
  Fraunces,
  IBM_Plex_Mono,
  Instrument_Serif,
  Oswald,
} from 'next/font/google';
import './globals.css';

const oswald = Oswald({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const alexBrush = Alex_Brush({
  weight: ['400'],
  subsets: ['latin'],
  variable: '--font-script',
  display: 'swap',
});

const instrumentSerif = Instrument_Serif({
  weight: ['400'],
  subsets: ['latin'],
  variable: '--font-letterpress',
  display: 'swap',
});

const cormorantGaramond = Cormorant_Garamond({
  weight: ['400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-salon',
  display: 'swap',
});

const fraunces = Fraunces({
  weight: ['400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-tasting',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  weight: ['400', '500', '600'],
  subsets: ['latin'],
  variable: '--font-mono-slip',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Cafe-Workflow — Editorial Dining & Kitchen OS',
  description: 'Table QR ordering, direct cafe UPI, cash or card settlement, and live kitchen pass.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${oswald.variable} ${dmSans.variable} ${alexBrush.variable} ${instrumentSerif.variable} ${cormorantGaramond.variable} ${fraunces.variable} ${ibmPlexMono.variable}`}
    >
      <body
        className="min-h-screen antialiased selection:bg-[#9A5B13]/20 selection:text-[#1C1917]"
        style={{ fontFamily: 'var(--font-sans)' }}
      >
        {children}
      </body>
    </html>
  );
}
