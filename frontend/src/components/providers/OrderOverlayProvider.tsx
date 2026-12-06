'use client';

import { useState, type ReactNode } from 'react';
import { OrderTraceabilityDrawer } from '@/features/orders/components/OrderTraceabilityDrawer';
import { OrderOverlayContext } from '@/hooks/useOpenOrder';

interface OrderOverlayProviderProps {
  children: ReactNode;
}

export function OrderOverlayProvider({ children }: OrderOverlayProviderProps) {
  const [orderCode, setOrderCode] = useState<string | null>(null);

  return (
    <OrderOverlayContext value={setOrderCode}>
      {children}
      {orderCode && (
        <OrderTraceabilityDrawer
          key={orderCode}
          code={orderCode}
          close={() => setOrderCode(null)}
        />
      )}
    </OrderOverlayContext>
  );
}
