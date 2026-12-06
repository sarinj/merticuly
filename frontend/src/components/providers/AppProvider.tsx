import type { ReactNode } from 'react';
import { OrderOverlayProvider } from './OrderOverlayProvider';
import { ReactQueryProvider } from './ReactQueryProvider';

interface AppProviderProps {
  children: ReactNode;
}

export function AppProvider({ children }: AppProviderProps) {
  return (
    <ReactQueryProvider>
      <OrderOverlayProvider>{children}</OrderOverlayProvider>
    </ReactQueryProvider>
  );
}
