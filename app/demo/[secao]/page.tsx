import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SecaoForaDaDemo } from '@/components/demo/telas-demo';
import { SECOES_DEMO, type SecaoDemo } from '@/lib/demo/secoes';

/* Itens do menu que ainda não têm tela nova: no /demo mostram um convite para criar a conta. */

type Parametros = { params: Promise<{ secao: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(SECOES_DEMO).map((secao) => ({ secao }));
}

function secaoValida(secao: string): secao is SecaoDemo {
  return Object.prototype.hasOwnProperty.call(SECOES_DEMO, secao);
}

export async function generateMetadata({ params }: Parametros): Promise<Metadata> {
  const { secao } = await params;
  return { title: secaoValida(secao) ? SECOES_DEMO[secao].titulo : 'Demonstração' };
}

export default async function PaginaSecaoDemo({ params }: Parametros) {
  const { secao } = await params;
  if (!secaoValida(secao)) notFound();
  return <SecaoForaDaDemo secao={secao} />;
}
