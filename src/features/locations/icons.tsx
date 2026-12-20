import { Box } from 'lucide-react';
import { LOCATION_ICONS } from './iconMap';

export function LocationIcon({ icon, className }: { icon: string; className?: string }) {
  const Icon = LOCATION_ICONS[icon]?.icon ?? Box;
  return <Icon aria-hidden className={className} />;
}
