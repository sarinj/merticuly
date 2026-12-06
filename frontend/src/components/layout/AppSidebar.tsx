'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';
import { OperatorSwitch } from './OperatorSwitch';
import { sidebarItems } from './sidebarItems';

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar
      className={cn(
        'sticky top-0 h-dvh border-r border-line',
        'mobile:static mobile:h-auto mobile:flex-row mobile:items-center mobile:border-b mobile:border-r-0'
      )}
    >
      <SidebarHeader>
        <Link
          href="/"
          className={cn(
            'flex min-h-16 items-center gap-2 border-b border-line px-4',
            'narrow:justify-center narrow:p-0 mobile:min-h-[52px] mobile:w-14 mobile:border-b-0'
          )}
        >
          <span className="grid size-9 place-items-center rounded-md bg-primary">
            <Image src="/figma/mark.svg" width={20} height={20} alt="" />
          </span>
          <span className="narrow:sr-only">
            <strong className="block text-base/[18px] font-[650]">
              Meticuly
            </strong>
            <small className="block font-mono leading-4 text-muted">MES</small>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="mobile:flex-none">
        <nav aria-label="Primary navigation">
          <SidebarMenu className="p-2 mobile:flex-row mobile:p-1">
            {sidebarItems.map(({ href, label, icon: Icon }) => {
              const isActive = pathname === href;

              return (
                <SidebarMenuItem key={href}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive}
                    className={cn(
                      'min-h-10 whitespace-nowrap font-medium',
                      'data-[active=true]:bg-[#dceffb] data-[active=true]:text-sky-900',
                      'narrow:justify-center mobile:min-w-[42px]'
                    )}
                  >
                    <Link
                      href={href}
                      aria-current={isActive ? 'page' : undefined}
                    >
                      {typeof Icon === 'string' ? (
                        <span className="grid size-5 shrink-0 place-items-center">
                          <Image src={Icon} alt="" width={17} height={17} />
                        </span>
                      ) : (
                        <Icon className="size-5 shrink-0" aria-hidden="true" />
                      )}
                      <span className="narrow:sr-only">{label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </nav>
      </SidebarContent>
      <SidebarFooter className="mobile:ml-auto">
        <OperatorSwitch />
      </SidebarFooter>
    </Sidebar>
  );
}
