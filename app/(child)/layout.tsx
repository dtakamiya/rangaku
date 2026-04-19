import { redirect } from 'next/navigation';
import { getChildSession } from '@/src/lib/auth/session';
import { FontSizeProvider } from '@/src/components/child/font-size-provider';
import { SoundProvider } from '@/src/components/child/sound-feedback';

export default async function ChildLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getChildSession();
  if (!session) redirect('/login');
  return (
    <FontSizeProvider>
      <SoundProvider>{children}</SoundProvider>
    </FontSizeProvider>
  );
}
