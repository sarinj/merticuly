'use client';

import { createContext, use } from 'react';

export const OrderOverlayContext = createContext<
  ((code: string) => void) | null
>(null);

export function useOpenOrder() {
  const open = use(OrderOverlayContext);
  if (!open) {
    throw new Error('useOpenOrder must be used within OrderOverlayProvider');
  }
  return open;
}
