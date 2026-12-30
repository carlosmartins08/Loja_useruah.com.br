'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';

export function RetryCatalog() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button type="button" className="min-h-11 rounded-xl bg-ruah-950 px-5 text-white disabled:opacity-60"
      disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      {pending ? 'Consultando catálogo…' : 'Tentar novamente'}
    </button>
  );
}
