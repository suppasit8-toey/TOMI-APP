import type { Metadata, Viewport } from 'next';
import {
  IBM_Plex_Sans_Thai,
  Kanit,
  Anuphan,
  Prompt,
  Plus_Jakarta_Sans,
  Libre_Barcode_39_Text
} from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { AnalyticsTracker } from '@/components/AnalyticsTracker';

const ibmPlexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-ibm-thai',
});

const kanit = Kanit({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-kanit',
});

const anuphan = Anuphan({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-anuphan',
});

const promptConfig = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-prompt',
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
});

const barcode = Libre_Barcode_39_Text({
  weight: ['400'],
  subsets: ['latin'],
  variable: '--font-barcode',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://www.xn--42cf2bdb5dorp5fubrbrf74a0b.com'),
  title: 'TOMI FILM MANAGEMENT SYSTEM',
  description: 'ระบบจัดการงานติดตั้งฟิล์ม TOMI FILM',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'TOMI FILM',
    description: 'ระบบจัดการงานติดตั้งฟิล์ม TOMI FILM',
    url: '/',
    siteName: 'TOMI FILM',
    images: [
      {
        url: '/images/hero/banner.png',
        width: 1200,
        height: 630,
        alt: 'TOMI FILM - บริการติดตั้งฟิล์มอาคารพรีเมียม',
      },
    ],
    locale: 'th_TH',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TOMI FILM',
    description: 'ระบบจัดการงานติดตั้งฟิล์ม TOMI FILM',
    images: ['/images/hero/banner.png'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#f6f8fb',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      data-font="ibm"
      className={`${ibmPlexThai.variable} ${kanit.variable} ${anuphan.variable} ${promptConfig.variable} ${jakarta.variable} ${barcode.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased text-slate-800 bg-[#f6f8fb] min-h-screen pb-safe pt-safe" suppressHydrationWarning>
        <AnalyticsTracker />
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
