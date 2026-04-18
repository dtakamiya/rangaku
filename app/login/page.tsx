import { loginWithPin } from '@/app/actions/auth';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-center text-2xl">PINを入力</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            action={async (formData: FormData) => {
              'use server';
              const result = await loginWithPin(formData);
              if (result?.error) {
                redirect(`/login?error=${encodeURIComponent(result.error)}`);
              }
            }}
            className="space-y-4"
          >
            <Input
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoFocus
              className="text-center text-3xl h-16 tracking-widest"
              placeholder="••••"
            />
            <ErrorDisplay searchParams={searchParams} />
            <Button type="submit" className="w-full h-14 text-lg">
              ログイン
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

async function ErrorDisplay({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  if (!params.error) return null;
  return (
    <p className="text-sm text-red-600 text-center">{params.error}</p>
  );
}
