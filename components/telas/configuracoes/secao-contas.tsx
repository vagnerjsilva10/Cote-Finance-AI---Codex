'use client';

import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Campo, Entrada } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { Selo } from '@/components/ui/selo';
import { motivoParaNaoExcluir, papelLegivel, type ContaFinanceiraConfig } from './regras';

/* Contas financeiras: lista das contas do login, criar outra (POST /api/workspaces no app) e excluir a aberta
   (DELETE /api/workspaces, com o nome digitado como confirmação). */

function ModalNovaConta({
  aberto,
  aoFechar,
  aoCriar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  aoCriar: (nome: string) => Promise<unknown>;
}) {
  const idForm = React.useId();
  const [nome, setNome] = React.useState('');
  const [erro, setErro] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);

  React.useEffect(() => {
    if (aberto) {
      setNome('');
      setErro(null);
    }
  }, [aberto]);

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!nome.trim()) {
      setErro('Dê um nome para a nova conta.');
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await aoCriar(nome.trim());
      aoFechar();
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível criar a conta.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={() => (salvando ? undefined : aoFechar())}
      titulo="Criar outra conta financeira"
      descricao="Use para separar, por exemplo, as finanças da casa e as da empresa. Cada conta tem carteiras, lançamentos e plano próprios."
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando} icone={Plus}>
            Criar conta
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-4" noValidate>
        <Campo rotulo="Nome da conta" erro={erro}>
          <Entrada
            data-autofoco
            value={nome}
            onChange={(evento) => {
              setNome(evento.target.value);
              setErro(null);
            }}
            placeholder="Ex.: Empresa, Casa ou Projeto"
            maxLength={80}
          />
        </Campo>
        <p className="text-[0.88rem] text-[var(--text-secondary)]">A conta nova começa no plano Free e já abre em seguida.</p>
      </form>
    </Modal>
  );
}

export function SecaoContas({
  contas,
  contaAtivaId,
  aoCriarConta,
  aoTrocarConta,
  abrirNovaConta,
  aoConsumirNovaConta,
}: {
  contas: ContaFinanceiraConfig[];
  contaAtivaId: string | null;
  aoCriarConta: (nome: string) => Promise<unknown>;
  aoTrocarConta?: (id: string) => void;
  abrirNovaConta?: boolean;
  aoConsumirNovaConta?: () => void;
}) {
  const [criando, setCriando] = React.useState(false);

  React.useEffect(() => {
    if (!abrirNovaConta) return;
    setCriando(true);
    aoConsumirNovaConta?.();
  }, [abrirNovaConta, aoConsumirNovaConta]);

  const ordenadas = React.useMemo(
    () => [...contas].sort((a, b) => (a.id === contaAtivaId ? -1 : b.id === contaAtivaId ? 1 : a.nome.localeCompare(b.nome, 'pt-BR'))),
    [contaAtivaId, contas]
  );

  return (
    <Cartao como="section" aria-labelledby="titulo-contas">
      <CartaoCabecalho
        id="titulo-contas"
        titulo="Contas financeiras"
        descricao="Cada conta tem carteiras, lançamentos e plano próprios."
        acao={
          <Botao variante="fantasma" tamanho="sm" icone={Plus} onClick={() => setCriando(true)}>
            Criar outra
          </Botao>
        }
      />
      <ul className="mt-4 divide-y divide-[var(--border-default)]">
        {ordenadas.map((conta) => {
          const ativa = conta.id === contaAtivaId;
          return (
            <li key={conta.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{conta.nome}</p>
                <p className="text-[0.85rem] text-[var(--text-secondary)]">{papelLegivel(conta.papel)}</p>
              </div>
              {ativa ? (
                <Selo tom="azul">Aberta agora</Selo>
              ) : aoTrocarConta ? (
                <Botao variante="texto" tamanho="sm" onClick={() => aoTrocarConta(conta.id)}>
                  Abrir esta conta
                </Botao>
              ) : null}
            </li>
          );
        })}
      </ul>
      <ModalNovaConta
        aberto={criando}
        aoFechar={() => setCriando(false)}
        aoCriar={aoCriarConta}
      />
    </Cartao>
  );
}

/** Zona de risco: excluir a conta financeira aberta. */
export function SecaoExcluirConta({
  contaAtiva,
  totalContas,
  aoExcluir,
}: {
  contaAtiva: ContaFinanceiraConfig | null;
  totalContas: number;
  aoExcluir: (conta: ContaFinanceiraConfig, confirmacao: string) => Promise<void>;
}) {
  const [aberto, setAberto] = React.useState(false);
  const [confirmacao, setConfirmacao] = React.useState('');
  const [erro, setErro] = React.useState<string | null>(null);
  const [excluindo, setExcluindo] = React.useState(false);
  const motivo = motivoParaNaoExcluir(contaAtiva, totalContas);
  const nomeConfere = Boolean(contaAtiva) && confirmacao.trim() === contaAtiva!.nome.trim();

  const abrir = () => {
    setConfirmacao('');
    setErro(null);
    setAberto(true);
  };

  const excluir = async () => {
    if (!contaAtiva) return;
    if (!nomeConfere) {
      setErro('Digite o nome da conta exatamente como aparece acima.');
      return;
    }
    setExcluindo(true);
    setErro(null);
    try {
      await aoExcluir(contaAtiva, confirmacao.trim());
      setAberto(false);
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível excluir a conta.');
    } finally {
      setExcluindo(false);
    }
  };

  return (
    <Cartao como="section" aria-labelledby="titulo-excluir-conta">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2 id="titulo-excluir-conta" className="text-[1.08rem] font-bold leading-snug tracking-[-0.02em]">
            Excluir a conta financeira {contaAtiva ? `"${contaAtiva.nome}"` : ''}
          </h2>
          <p className="text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
            Apaga de vez as carteiras, lançamentos, metas, dívidas, investimentos e o histórico desta conta. Não dá para desfazer.
          </p>
          {motivo ? <p className="text-[0.88rem] font-semibold text-[var(--text-secondary)]">{motivo}</p> : null}
        </div>
        <Botao variante="perigo" icone={Trash2} onClick={abrir} disabled={Boolean(motivo)} className="shrink-0">
          Excluir conta
        </Botao>
      </div>

      <Modal
        aberto={aberto}
        aoFechar={() => (excluindo ? undefined : setAberto(false))}
        titulo="Excluir esta conta financeira?"
        descricao="Tudo o que está nela será apagado. Depois, a próxima conta da lista abre no lugar."
        largura="sm"
        rodape={
          <>
            <Botao variante="fantasma" onClick={() => setAberto(false)} disabled={excluindo}>
              Voltar
            </Botao>
            <Botao variante="perigo" icone={Trash2} carregando={excluindo} disabled={!nomeConfere} onClick={excluir}>
              Excluir de vez
            </Botao>
          </>
        }
      >
        <Campo rotulo={`Para confirmar, digite: ${contaAtiva?.nome ?? ''}`} erro={erro}>
          <Entrada
            data-autofoco
            value={confirmacao}
            onChange={(evento) => {
              setConfirmacao(evento.target.value);
              setErro(null);
            }}
            autoComplete="off"
          />
        </Campo>
      </Modal>
    </Cartao>
  );
}
