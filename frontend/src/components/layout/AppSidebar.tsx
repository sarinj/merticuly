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
          aria-label="Meticuly home"
          className={cn(
            'flex min-h-16 items-center border-b border-line px-4',
            'narrow:justify-center narrow:p-0 mobile:min-h-[52px] mobile:w-14 mobile:border-b-0'
          )}
        >
          <Image
            src="/brand/meticuly-logo.png"
            width={154}
            height={31}
            alt=""
            className="h-auto narrow:hidden"
          />
          <Image
            src="/brand/meticuly-icon.png"
            width={44}
            height={44}
            alt=""
            className="hidden narrow:block"
          />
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
