import type { Metadata } from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import { AppShell } from '@/components/layout/AppShell';
import { AppProvider } from '@/components/providers/AppProvider';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Meticuly',
  icons: { icon: '/brand/meticuly-icon.png' },
  description:
    'Manufacturing orders, step reservations, inventory and traceability.',
};

interface RootLayoutProps {
  readonly children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
