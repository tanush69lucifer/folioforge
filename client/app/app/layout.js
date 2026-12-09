'use client';
import { usePathname } from 'next/navigation';
import AppShell from '@/components/ui/AppShell';

export default function CreatorLayout({ children }) {
  const path = usePathname();
  return <AppShell role="CREATOR" bare={path === '/app/editor'}>{children}</AppShell>;
}
