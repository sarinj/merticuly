'use client';

import { createContext, useContext } from 'react';

export const OrderOverlayContext = createContext<(code: string) => void>(
  () => {}
);
export const useOpenOrder = () => useContext(OrderOverlayContext);
