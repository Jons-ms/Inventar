import { CalendarClock, Ellipsis, History, Package, ShoppingCart, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Запаси', icon: Package, end: true },
  { to: '/shopping', label: 'Покупки', icon: ShoppingCart },
  { to: '/expiry', label: 'Терміни', icon: CalendarClock },
  { to: '/history', label: 'Історія', icon: History },
  { to: '/more', label: 'Ще', icon: Ellipsis },
];
