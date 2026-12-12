'use client';

import * as React from 'react';
import { LogOut } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { BotaoLink, Botao } from '@/components/ui/botao';
import { CabecalhoPagina } from '@/components/ui/cabecalho-pagina';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Selo } from '@/components/ui/selo';
import { SecaoPerfil } from './secao-perfil';
import { SecaoPreferencias } from './secao-preferencias';
import { SecaoContas, SecaoExcluirConta } from './secao-contas';
import {
  NOME_PLANO,
  autorDoEvento,
  rotuloDoEvento,
  type ContaFinanceiraConfig,
  type EventoConfig,
  type PerfilConfig,
  type PlanoConfig,
  type PreferenciasConfig,
  type UsoPlano,
} from './regras';

/* Configurações: perfil, plano, contas financeiras (criar outra, abrir, excluir), preferências da conta aberta e a
   atividade recente. Componente de apresentação: o app grava no Supabase Auth e nas rotas /api/workspaces e
   /api/onboarding; o /demo guarda tudo na memória da aba. */

export type TelaConfiguracoesProps = {
  carregando: boolean;
  perfil: PerfilConfig;
  plano: PlanoConfig;
  /** Só no Free: lançamentos e usos da IA no mês. */
  uso?: { lancamentos: UsoPlano | null; ia: UsoPlano | null } | null;
  hrefAssinatura: string;
  hrefLancamentos: string;
  contas: ContaFinanceiraConfig[];
  contaAtivaId: string | null;
  preferencias: PreferenciasConfig | null;
  eventos: EventoConfig[];
  /** Abre o formulário de nova conta assim que a tela monta (?novaConta=1). */
  abrirNovaConta?: boolean;
  aoConsumirNovaConta?: () => void;
  aoSalvarPerfil: (dados: PerfilConfig) => Promise<string | null>;
  aoSalvarPreferencias: (dados: PreferenciasConfig) => Promise<void>;
  /** Pode devolver um texto para o aviso de conta criada (o /demo explica que os dados continuam na conta de exemplo). */
  aoCriarConta: (nome: string) => Promise<string | void>;
  aoTrocarConta?: (id: string) => void;
  aoExcluirConta: (conta: ContaFinanceiraConfig, confirmacao: string) => Promise<void>;
  aoSair?: () => void;
  avisoTopo?: React.ReactNode;
};

function formatarMomento(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

function BarraUso({ rotulo, uso }: { rotulo: string; uso: UsoPlano }) {
  const percentual = uso.limite > 0 ? Math.min(100, Math.round((uso.usados / uso.limite) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[0.9rem]">
        <span className="text-[var(--text-secondary)]">{rotulo}</span>
        <span className="font-semibold">
          {uso.usados} de {uso.limite}
        </span>
      </div>
      <div className="cj-barra mt-1.5" role="progressbar" aria-label={rotulo} aria-valuenow={percentual} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${percentual}%` }} className={percentual >= 100 ? 'bg-[var(--danger)]' : undefined} />
      </div>
    </div>
  );
}

function Esqueleto() {
  return (
    <div className="space-y-4" role="status" aria-label="Carregando suas configurações">
      {[0, 1].map((indice) => (
        <Cartao key={indice} className="space-y-3">
          <div className="h-5 w-1/3 animate-pulse rounded-[var(--radius-sm)] bg-[var(--bg-secondary)]" />
          <div className="h-4 w-2/3 animate-pulse rounded-[var(--radius-sm)] bg-[var(--bg-secondary)]" />
          <div className="h-11 w-full animate-pulse rounded-[var(--radius-md)] bg-[var(--bg-secondary)]" />
        </Cartao>
      ))}
    </div>
  );
}

export function TelaConfiguracoes({
  carregando,
  perfil,
  plano,
  uso,
  hrefAssinatura,
  hrefLancamentos,
  contas,
  contaAtivaId,
  preferencias,
  eventos,
  abrirNovaConta,
  aoConsumirNovaConta,
  aoSalvarPerfil,
  aoSalvarPreferencias,
  aoCriarConta,
  aoTrocarConta,
  aoExcluirConta,
  aoSair,
  avisoTopo,
}: TelaConfiguracoesProps) {
  const contaAtiva = contas.find((conta) => conta.id === contaAtivaId) ?? null;
  // Fica aqui (e não no cartão das contas) porque a tela recarrega quando a conta nova abre.
  const [contaCriada, setContaCriada] = React.useState<{ nome: string; texto: string } | null>(null);

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        eyebrow="Sua conta"
        titulo="Configurações"
        descricao="Perfil, plano, contas financeiras e preferências."
        acoes={
          aoSair ? (
            <Botao variante="fantasma" icone={LogOut} onClick={aoSair}>
              Sair
            </Botao>
          ) : null
        }
      />

      {avisoTopo}
      {contaCriada ? (
        <Aviso tom="sucesso" titulo={`Conta ${contaCriada.nome} criada`}>
          {contaCriada.texto}
        </Aviso>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-4">
          <SecaoPerfil perfil={perfil} aoSalvar={aoSalvarPerfil} />
          {carregando || !preferencias ? null : <SecaoPreferencias preferencias={preferencias} aoSalvar={aoSalvarPreferencias} />}
        </div>

        <div className="space-y-4">
          {carregando ? (
            <Esqueleto />
          ) : (
            <>
              <Cartao como="section" aria-labelledby="titulo-plano">
                <CartaoCabecalho
                  id="titulo-plano"
                  titulo="Plano"
                  descricao={contaAtiva ? `Da conta financeira ${contaAtiva.nome}.` : undefined}
                  acao={<Selo tom={plano === 'FREE' ? 'neutro' : 'azul'}>{NOME_PLANO[plano]}</Selo>}
                />
                {plano === 'FREE' && uso && (uso.lancamentos || uso.ia) ? (
                  <div className="mt-4 space-y-3">
                    {uso.lancamentos ? <BarraUso rotulo="Lançamentos neste mês" uso={uso.lancamentos} /> : null}
                    {uso.ia ? <BarraUso rotulo="Usos da IA neste mês" uso={uso.ia} /> : null}
                  </div>
                ) : null}
                <div className="mt-4">
                  {plano === 'FREE' ? (
                    <BotaoLink href={hrefAssinatura} seta>
                      Conhecer o Pro
                    </BotaoLink>
                  ) : (
                    <BotaoLink href={hrefAssinatura} variante="fantasma">
                      Ver assinatura
                    </BotaoLink>
                  )}
                </div>
              </Cartao>

              <SecaoContas
                contas={contas}
                contaAtivaId={contaAtivaId}
                aoCriarConta={async (nome) => {
                  const texto = await aoCriarConta(nome);
                  setContaCriada({ nome, texto: texto || 'Ela já está aberta. O que você lançar agora entra nela.' });
                }}
                aoTrocarConta={aoTrocarConta}
                abrirNovaConta={abrirNovaConta}
                aoConsumirNovaConta={aoConsumirNovaConta}
              />

              <Cartao como="section" aria-labelledby="titulo-atividade">
                <CartaoCabecalho id="titulo-atividade" titulo="Atividade recente" descricao="O que mudou nesta conta financeira." />
                {eventos.length === 0 ? (
                  <EstadoVazio
                    compacto
                    titulo="Nada por aqui ainda"
                    texto="Os lançamentos e as mudanças desta conta aparecem aqui."
                    acao={
                      <BotaoLink href={hrefLancamentos} tamanho="sm">
                        Fazer um lançamento
                      </BotaoLink>
                    }
                  />
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--border-default)]">
                    {eventos.slice(0, 8).map((evento) => (
                      <li key={evento.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[0.95rem] font-semibold">{rotuloDoEvento(evento.tipo)}</p>
                          <p className="text-[0.82rem] text-[var(--text-secondary)]">{autorDoEvento(evento.autor)}</p>
                        </div>
                        <span className="shrink-0 text-[0.82rem] text-[var(--text-secondary)]">{formatarMomento(evento.criadoEm)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Cartao>
            </>
          )}
        </div>
      </div>

      {carregando ? null : <SecaoExcluirConta contaAtiva={contaAtiva} totalContas={contas.length} aoExcluir={aoExcluirConta} />}
    </div>
  );
}
