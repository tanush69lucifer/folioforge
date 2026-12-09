import './globals.css';
import '@/components/templates/templates.css';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/ui/Toast';
import { SITE_URL } from '@/lib/config';

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'FolioForge — GitHub → Portfolio in 20 seconds', template: '%s · FolioForge' },
  description: 'Type a GitHub username. Get a beautiful live portfolio and a one-page resume PDF — written, designed and kept up to date automatically.',
  openGraph: { title: 'FolioForge', description: 'GitHub → Portfolio in 20 seconds', type: 'website' },
};

export const viewport = { themeColor: '#0B0D12', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
