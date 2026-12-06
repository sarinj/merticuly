'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { makeQueryClient } from '@/services/shared/queryClient';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { OperatorSwitch } from './OperatorSwitch';
import { CreateOrderModal } from '@/features/orders/components/CreateOrderModal';
import { OrderOverlayContext } from '@/hooks/useOpenOrder';
import { OrderTraceabilityDrawer } from '@/features/orders/components/OrderTraceabilityDrawer';

const nav = [
  ['/', 'Dashboard Overview', 'dashboard', 15],
  ['/pipeline', 'Production Pipeline', 'pipeline', 15],
  ['/orders', 'Orders Directory', 'orders', 15],
  ['/resources', 'Resource & Inventory', 'resources', 17],
] as const;

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [client] = useState(makeQueryClient);
  const [create, setCreate] = useState(false);
  const [orderCode, setOrderCode] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const pathname = usePathname();
  const router = useRouter();

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = search.trim();
    router.push(
      term ? `/orders?${new URLSearchParams({ search: term })}` : '/orders'
    );
  }

  return (
    <QueryClientProvider client={client}>
      <OrderOverlayContext.Provider value={setOrderCode}>
        <div className="app-shell">
          <aside className="rail">
            <Link href="/" className="brand">
              <span className="brand-mark">
                <img src="/figma/mark.svg" width="20" height="20" alt="" />
              </span>
              <span>
                <strong>Meticuly</strong>
                <small className="mono">MES</small>
              </span>
            </Link>
            <nav aria-label="Primary navigation">
              {nav.map(([href, label, icon, size]) => (
                <Link
                  href={href}
                  key={href}
                  aria-current={pathname === href ? 'page' : undefined}
                >
                  <span className="figma-icon nav-icon">
                    <img
                      src={`/figma/${icon}.svg`}
                      width={size}
                      height={size}
                      alt=""
                    />
                  </span>
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
            <OperatorSwitch />
          </aside>
          <div className="workspace">
            <header className="utility">
              <form className="search-field" onSubmit={submitSearch}>
                <span className="figma-icon">
                  <img src="/figma/search.svg" width="14" height="14" alt="" />
                </span>
                <Input
                  type="search"
                  aria-label="Global order search"
                  placeholder="Search Order ID, Case Ref, or Lot…"
                  maxLength={100}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </form>
              <Button onClick={() => setCreate(true)}>
                <span className="figma-icon">
                  <img src="/figma/plus.svg" width="11" height="11" alt="" />
                </span>
                New Manufacturing Order
              </Button>
            </header>
            <main>{children}</main>
          </div>
        </div>
        {create && <CreateOrderModal close={() => setCreate(false)} />}
        {orderCode && (
          <OrderTraceabilityDrawer
            key={orderCode}
            code={orderCode}
            close={() => setOrderCode(null)}
          />
        )}
      </OrderOverlayContext.Provider>
      {process.env.NODE_ENV === 'development' && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  );
}
