import {
  Archive,
  ChartNoAxesColumn,
  ClipboardList,
  LayoutDashboard,
  type LucideIcon,
} from 'lucide-react';

interface SidebarItem {
  href: string;
  label: string;
  icon: LucideIcon | string;
}

export const sidebarItems: readonly SidebarItem[] = [
  { href: '/', label: 'Dashboard Overview', icon: LayoutDashboard },
  { href: '/pipeline', label: 'Production Pipeline', icon: ChartNoAxesColumn },
  { href: '/orders', label: 'Orders Directory', icon: ClipboardList },
  { href: '/resources', label: 'Resource & Inventory', icon: Archive },
  {
    href: '/settings',
    label: 'Settings',
    icon: '/figma/settings/settings.svg',
  },
];
