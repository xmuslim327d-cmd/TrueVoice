import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TrueVoice — Voice Model Studio',
  description: 'A private workspace for training voice models with permission.',
  applicationName: 'TrueVoice',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'TrueVoice' },
  icons: { icon: '/icons/truevoice.svg', apple: '/icons/truevoice.svg' },
};
export const viewport: Viewport = { themeColor: '#080a0e', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
