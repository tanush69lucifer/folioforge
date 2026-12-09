'use client';
import AppShell from '@/components/ui/AppShell';

export default function AdminLayout({ children }) {
  return <AppShell role="ADMIN">{children}</AppShell>;
}
