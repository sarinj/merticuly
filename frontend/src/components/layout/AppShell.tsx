'use client';

import { useState, type SubmitEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search, SquarePlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AppSidebar } from './AppSidebar';
import { CreateOrderModal } from '@/features/orders/components/CreateOrderModal';
import { cn } from '@/lib/utils';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const [create, setCreate] = useState(false);
  const [search, setSearch] = useState('');
  const router = useRouter();

  function submitSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = search.trim();
    router.push(
      term ? `/orders?${new URLSearchParams({ search: term })}` : '/orders'
    );
  }

  return (
    <>
      <div className="grid grid-cols-[240px_minmax(0,_1fr)] min-h-dvh narrow:grid-cols-[64px_minmax(0,_1fr)] mobile:block">
        <AppSidebar />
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
              <Search className="size-[18px] shrink-0" aria-hidden="true" />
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
              <SquarePlus className="size-[18px]" aria-hidden="true" />
              New Manufacturing Order
            </Button>
          </header>
          <main>{children}</main>
        </div>
      </div>
      {create && <CreateOrderModal close={() => setCreate(false)} />}
    </>
  );
}
