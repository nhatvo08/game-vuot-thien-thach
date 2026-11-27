import type { Metadata, Viewport } from 'next';
import { Chakra_Petch, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const chakraPetch = Chakra_Petch({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Astral Drift — Vượt Bão Thiên Thạch 3D',
  description: 'Game 3D endless runner điều khiển phi thuyền né thiên thạch trong vũ trụ bằng Three.js và WebGL.',
  openGraph: {
    title: 'Astral Drift — Vượt Bão Thiên Thạch 3D',
    description: 'Game 3D endless runner điều khiển phi thuyền né thiên thạch trong vũ trụ bằng Three.js và WebGL.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Astral Drift — Vượt Bão Thiên Thạch 3D',
    description: 'Game 3D endless runner điều khiển phi thuyền né thiên thạch trong vũ trụ bằng Three.js và WebGL.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#050811',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${chakraPetch.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        data-state="loading"
        className="bg-[#050811] text-slate-100 antialiased overflow-hidden select-none font-sans"
      >
        {children}
      </body>
    </html>
  );
}
