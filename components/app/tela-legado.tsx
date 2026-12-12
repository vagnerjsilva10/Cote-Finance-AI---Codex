'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { Tab } from '@/app/app/_legado/app-legado';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { ROTA_DA_ABA } from '@/components/app/rotas';

/* Telas que ainda não foram redesenhadas: monta o componente antigo dentro da casca nova, só com o conteúdo da aba.
   É carregado sob demanda para não pesar nas telas novas. */

function Carregando() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status">
      <span className="size-10 animate-spin rounded-full border-4 border-[var(--primary)] border-t-transparent" aria-hidden="true" />
      <span className="sr-only">Carregando...</span>
    </div>
  );
}

const AppLegado = dynamic(() => import('@/app/app/_legado/app-legado').then((modulo) => modulo.AppLegado), {
  ssr: false,
  loading: Carregando,
});

function TelaLegadoInterna({ aba }: { aba: Tab }) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();
  const { workspaceAtivoId } = useSessao();
  const aoNavegar = React.useCallback((proxima: Tab) => router.push(ROTA_DA_ABA[proxima]), [router]);
  const aoConsumirNovaConta = React.useCallback(() => {
    router.replace(pathname || ROTA_DA_ABA[aba], { scroll: false });
  }, [aba, pathname, router]);

  // A chave remonta o componente antigo quando a conta financeira muda na casca nova (ele lê a conta ativa ao montar).
  return (
    <AppLegado
      key={workspaceAtivoId ?? 'sem-conta'}
      embutido={{ aba, aoNavegar, novaConta: parametros.get('novaConta') === '1', aoConsumirNovaConta }}
    />
  );
}

export function TelaLegado({ aba }: { aba: Tab }) {
  return (
    <React.Suspense fallback={<Carregando />}>
      <TelaLegadoInterna aba={aba} />
    </React.Suspense>
  );
}
