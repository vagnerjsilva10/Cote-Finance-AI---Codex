'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor } from '@/components/telas/campo-valor';
import { ATALHOS_CARTEIRA, type DadosFormCarteira } from './regras';
import { TIPOS_CARTEIRA, tipoCarteiraPeloNome, type TipoCarteira } from '@/lib/tipo-carteira';

/* Criar uma carteira: nome e quanto tem nela hoje. O saldo depois muda pelos lançamentos. */

export function FormCarteira({
  aberto,
  aoFechar,
  nomesExistentes,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Para avisar quando já existe uma carteira com o mesmo nome. */
  nomesExistentes: string[];
  aoSalvar: (dados: DadosFormCarteira) => Promise<void>;
}) {
  const [nome, setNome] = React.useState('');
  const [tipo, setTipo] = React.useState<TipoCarteira>('BANK');
  const tipoTocadoRef = React.useRef(false);
  const [saldo, setSaldo] = React.useState('');
  const [negativo, setNegativo] = React.useState(false);
  const [erroNome, setErroNome] = React.useState<string | null>(null);
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const idForm = React.useId();

  React.useEffect(() => {
    if (!aberto) return;
    setNome('');
    setSaldo('');
    setNegativo(false);
    setErroNome(null);
    setErroGeral(null);
  }, [aberto]);

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) {
      setErroNome('Dê um nome para a carteira, por exemplo "Conta corrente".');
      return;
    }
    if (nomesExistentes.some((existente) => existente.trim().toLowerCase() === nomeLimpo.toLowerCase())) {
      setErroNome('Já existe uma carteira com esse nome. Use outro para não confundir nos lançamentos.');
      return;
    }
    setErroNome(null);
    setSalvando(true);
    setErroGeral(null);
    try {
      const valor = lerValor(saldo);
      await aoSalvar({ nome: nomeLimpo, saldoInicial: negativo ? -valor : valor, tipo });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível criar a carteira. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo="Nova carteira"
      descricao="Crie uma carteira para cada conta, cartão ou lugar onde você guarda dinheiro."
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            Criar carteira
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <Campo rotulo="Nome da carteira" erro={erroNome ?? undefined}>
          <Entrada
            value={nome}
            onChange={(evento) => {
              setNome(evento.target.value);
              if (!tipoTocadoRef.current) setTipo(tipoCarteiraPeloNome(evento.target.value));
            }}
            placeholder="Ex.: Conta do banco"
            maxLength={80}
            data-autofoco
          />
        </Campo>
        <div className="-mt-2 flex flex-wrap gap-2" role="group" aria-label="Sugestões de nome">
          {ATALHOS_CARTEIRA.map((atalho) => (
            <button
              key={atalho}
              type="button"
              onClick={() => {
                setNome(atalho);
                if (!tipoTocadoRef.current) setTipo(tipoCarteiraPeloNome(atalho));
              }}
              aria-pressed={nome === atalho}
              className={cn(
                'min-h-9 rounded-[var(--radius-pill)] border px-3 text-[0.88rem] font-semibold transition-colors',
                nome === atalho
                  ? 'border-[var(--primary)] bg-[color:var(--primary-soft)] text-[var(--primary-strong)]'
                  : 'border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              )}
            >
              {atalho}
            </button>
          ))}
        </div>
        <Campo rotulo="Tipo" ajuda="Cartão de crédito e reserva ficam fora do dinheiro disponível para gastar.">
          <Selecao
            value={tipo}
            onChange={(evento) => {
              tipoTocadoRef.current = true;
              setTipo(evento.target.value as TipoCarteira);
            }}
          >
            {TIPOS_CARTEIRA.map((opcao) => (
              <option key={opcao.valor} value={opcao.valor}>
                {opcao.rotulo}
              </option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Saldo de hoje" opcional ajuda="Quanto tem nesta carteira agora. Pode deixar em branco e ajustar depois.">
          <EntradaValor valor={saldo} aoMudar={setSaldo} destaque />
        </Campo>
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={negativo}
            onChange={(evento) => setNegativo(evento.target.checked)}
            className="size-5 accent-[var(--primary)]"
          />
          Este saldo está negativo (fatura ou cheque especial)
        </label>
        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
