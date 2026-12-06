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
import { cn } from '@/lib/utils';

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
        <div className="grid grid-cols-[240px_minmax(0,_1fr)] min-h-dvh narrow:grid-cols-[64px_minmax(0,_1fr)] mobile:block">
          <aside
            className={cn(
              'sticky top-0 flex h-dvh flex-col border-r border-line bg-white',
              'mobile:static mobile:h-auto mobile:flex-row mobile:items-center mobile:border-b mobile:border-r-0'
            )}
          >
            <Link
              href="/"
              className={cn(
                'flex min-h-16 items-center gap-2 border-b border-line px-4',
                'narrow:justify-center narrow:p-0 mobile:min-h-[52px] mobile:w-14 mobile:border-b-0'
              )}
            >
              <span className="grid place-items-center w-9 h-9 bg-primary rounded-md">
                <img src="/figma/mark.svg" width="20" height="20" alt="" />
              </span>
              <span className="narrow:sr-only">
                <strong className="block text-base/[18px] font-[650]">
                  Meticuly
                </strong>
                <small className="block font-mono leading-4 text-muted">
                  MES
                </small>
              </span>
            </Link>
            <nav
              aria-label="Primary navigation"
              className="grid gap-1 p-2 mobile:flex mobile:p-1"
            >
              {nav.map(([href, label, icon, size]) => (
                <Link
                  href={href}
                  key={href}
                  aria-current={pathname === href ? 'page' : undefined}
                  className={cn(
                    'flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md p-2 font-medium text-slate-700',
                    'aria-[current=page]:bg-[#dceffb] aria-[current=page]:text-sky-900',
                    '[&:hover:not([aria-current])]:bg-surface narrow:justify-center mobile:min-w-[42px]'
                  )}
                >
                  <span className="inline-grid size-5 flex-none place-items-center">
                    <img
                      src={`/figma/${icon}.svg`}
                      width={size}
                      height={size}
                      alt=""
                    />
                  </span>
                  <span className="narrow:sr-only">{label}</span>
                </Link>
              ))}
            </nav>
            <OperatorSwitch />
          </aside>
          <div>
            <header
              className={cn(
                'sticky top-0 z-[5] flex h-16 items-center justify-between gap-4 border-b border-line bg-white px-6',
                'mobile:static mobile:h-auto mobile:flex-wrap mobile:gap-2 mobile:px-3 mobile:py-2'
              )}
            >
              <form
                className={cn(
                  'flex',
                  'mobile:flex-[1_1_220px]',
                  'items-center gap-2 w-[min(448px,_100%)] min-w-[0] py-0 px-3 text-muted h-[38px] bg-surface border',
                  'border-line rounded-md',
                  'focus-within:border-medical-cyan [&_input]:border-0 [&_input]:bg-transparent [&_input]:min-w-[0]',
                  '[&_input]:w-full [&_input]:[outline:none] [&_input::placeholder]:text-muted'
                )}
                onSubmit={submitSearch}
              >
                <span className="inline-grid size-[18px] flex-none place-items-center">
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
              <Button
                className="mobile:px-2 mobile:text-[12px]"
                onClick={() => setCreate(true)}
              >
                <span className="inline-grid size-[18px] flex-none place-items-center">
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
