import type { ComponentProps } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cn } from '@/lib/utils';

export function Sidebar({ className, ...props }: ComponentProps<'aside'>) {
  return (
    <aside
      data-sidebar="sidebar"
      className={cn('flex flex-col bg-white text-ink', className)}
      {...props}
    />
  );
}

export function SidebarHeader(props: ComponentProps<'div'>) {
  return <div data-sidebar="header" {...props} />;
}

export function SidebarContent({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-sidebar="content"
      className={cn('min-h-0 flex-1 overflow-auto', className)}
      {...props}
    />
  );
}

export function SidebarFooter(props: ComponentProps<'div'>) {
  return <div data-sidebar="footer" {...props} />;
}

export function SidebarMenu({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-sidebar="menu"
      className={cn('flex min-w-0 flex-col gap-1', className)}
      {...props}
    />
  );
}

export function SidebarMenuItem(props: ComponentProps<'li'>) {
  return <li data-sidebar="menu-item" {...props} />;
}

interface SidebarMenuButtonProps extends ComponentProps<'button'> {
  asChild?: boolean;
  isActive?: boolean;
}

export function SidebarMenuButton({
  asChild,
  isActive = false,
  className,
  ...props
}: SidebarMenuButtonProps) {
  const Component = asChild ? Slot : 'button';

  return (
    <Component
      data-sidebar="menu-button"
      data-active={isActive}
      className={cn(
        'flex w-full items-center gap-2 rounded-md p-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary',
        'text-slate-700 hover:bg-surface data-[active=true]:bg-blue-soft data-[active=true]:font-medium',
        className
      )}
      {...props}
    />
  );
}
