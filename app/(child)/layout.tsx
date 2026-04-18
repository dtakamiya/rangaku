import { redirect } from 'next/navigation';
import { getChildSession } from '@/src/lib/auth/session';

export default async function ChildLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getChildSession();
  if (!session) redirect('/login');
  return <>{children}</>;
}
