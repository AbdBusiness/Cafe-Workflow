import type { Metadata, Viewport } from 'next';
import { Alex_Brush, DM_Sans, Oswald } from 'next/font/google';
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

export const metadata: Metadata = {
  title: 'Cafe-Workflow — Editorial Dining & Kitchen OS',
  description: 'Table QR ordering, direct cafe UPI or counter settlement, and live kitchen pass.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${oswald.variable} ${dmSans.variable} ${alexBrush.variable}`}>
      <body
        className="min-h-screen antialiased selection:bg-[#9A5B13]/20 selection:text-[#1C1917]"
        style={{ fontFamily: 'var(--font-sans)' }}
      >
        {children}
      </body>
    </html>
  );
}
