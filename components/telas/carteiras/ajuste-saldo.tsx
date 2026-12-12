'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor } from '@/components/telas/campo-valor';
import { chaveDia, formatarMoeda } from '@/components/telas/formatos';
import type { DadosFormLancamento } from '@/components/telas/lancamentos/form-lancamento';
import type { CarteiraTela } from './regras';

/* Ajustar saldo: a pessoa diz quanto tem de verdade e a diferença vira um lançamento "Ajuste de saldo" (entrada se
   faltava dinheiro no app, saída se sobrava). É o mesmo lançamento que o app antigo abria para ajustar. */

const DESCRICAO_AJUSTE = 'Ajuste de saldo';

export function AjusteSaldo({
  carteira,
  aoFechar,
  aoSalvar,
}: {
  /** Carteira a ajustar (null = fechado). */
  carteira: CarteiraTela | null;
  aoFechar: () => void;
  aoSalvar: (dados: DadosFormLancamento) => Promise<void>;
}) {
  const [saldo, setSaldo] = React.useState('');
  const [negativo, setNegativo] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const idForm = React.useId();

  React.useEffect(() => {
    if (!carteira) return;
    setSaldo('');
    setNegativo(false);
    setErro(null);
  }, [carteira]);

  const informado = saldo.trim() !== '';
  const novoSaldo = (negativo ? -1 : 1) * lerValor(saldo);
  const diferenca = carteira ? Math.round((novoSaldo - carteira.saldo) * 100) / 100 : 0;

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!carteira) return;
    if (!informado) {
      setErro('Informe quanto tem nesta carteira hoje.');
      return;
    }
    if (diferenca === 0) {
      aoFechar();
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await aoSalvar({
        tipo: diferenca > 0 ? 'income' : 'expense',
        valor: Math.abs(diferenca),
        descricao: DESCRICAO_AJUSTE,
        categoria: 'Outros',
        data: chaveDia(new Date()),
        carteira: carteira.nome,
        carteiraDestino: '',
        formaPagamento: 'Outro',
        comprovanteUrl: null,
        recorrente: false,
        frequencia: 'MONTHLY',
        fimRecorrencia: '',
      });
      aoFechar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível ajustar o saldo. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={Boolean(carteira)}
      aoFechar={() => (salvando ? undefined : aoFechar())}
      titulo={carteira ? `Ajustar saldo de ${carteira.nome}` : 'Ajustar saldo'}
      descricao={carteira ? `No app, o saldo está em ${formatarMoeda(carteira.saldo)}. Informe quanto tem de verdade.` : undefined}
      largura="sm"
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando} disabled={informado && diferenca === 0}>
            Ajustar saldo
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-4" noValidate>
        <Campo rotulo="Saldo de verdade hoje">
          <EntradaValor valor={saldo} aoMudar={setSaldo} destaque data-autofoco />
        </Campo>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={negativo}
            onChange={(evento) => setNegativo(evento.target.checked)}
            className="size-5 accent-[var(--primary)]"
          />
          Este saldo está negativo
        </label>
        {informado && carteira ? (
          <p className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-4 text-[0.95rem] leading-relaxed text-[var(--text-secondary)]">
            {diferenca === 0
              ? 'O saldo já está certo. Não precisa ajustar.'
              : `Será lançada uma ${diferenca > 0 ? 'entrada' : 'saída'} de ${formatarMoeda(Math.abs(diferenca))} em ${carteira.nome}, com a descrição "${DESCRICAO_AJUSTE}".`}
          </p>
        ) : null}
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      </form>
    </Modal>
  );
}
