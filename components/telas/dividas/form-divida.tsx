'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor, textoDoValor } from '@/components/telas/campo-valor';
import {
  CATEGORIAS_DIVIDA,
  paraChaveLocal,
  proximoDiaDoMes,
  vencimentoDaDivida,
  type DadosFormDivida,
  type DividaTela,
} from './regras';

/* Criar ou editar uma dívida com valor total. Mesmos campos e validações do app antigo. */

type Erros = Partial<Record<'credor' | 'valorOriginal' | 'valorPago' | 'jurosMensal' | 'vencimento', string>>;

function estadoInicial(inicial: DividaTela | null) {
  if (!inicial) {
    return {
      credor: '',
      valorOriginal: '',
      valorPago: '',
      temJuros: false,
      jurosMensal: '0',
      vencimento: paraChaveLocal(proximoDiaDoMes(10)),
      categoria: CATEGORIAS_DIVIDA[0],
    };
  }
  return {
    credor: inicial.credor,
    valorOriginal: textoDoValor(inicial.valorOriginal),
    valorPago: textoDoValor(Math.max(0, inicial.valorOriginal - inicial.valorRestante)),
    temJuros: inicial.jurosMensal > 0,
    jurosMensal: String(inicial.jurosMensal),
    vencimento: inicial.vencimento ? inicial.vencimento.slice(0, 10) : paraChaveLocal(vencimentoDaDivida(inicial)),
    categoria: inicial.categoria,
  };
}

export function FormDivida({
  aberto,
  aoFechar,
  inicial,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Dívida em edição (null = nova). */
  inicial: DividaTela | null;
  aoSalvar: (dados: DadosFormDivida) => Promise<void>;
}) {
  const [form, setForm] = React.useState(() => estadoInicial(inicial));
  const [erros, setErros] = React.useState<Erros>({});
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const idForm = React.useId();

  React.useEffect(() => {
    if (!aberto) return;
    setForm(estadoInicial(inicial));
    setErros({});
    setErroGeral(null);
  }, [aberto, inicial]);

  const atualizar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) =>
    setForm((atual) => ({ ...atual, [campo]: valor }));

  const categorias = CATEGORIAS_DIVIDA.includes(form.categoria) ? CATEGORIAS_DIVIDA : [form.categoria, ...CATEGORIAS_DIVIDA];

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const valorOriginal = lerValor(form.valorOriginal);
    const valorPago = lerValor(form.valorPago);
    const juros = Number(String(form.jurosMensal).replace(',', '.'));
    const novosErros: Erros = {};
    if (!form.credor.trim()) novosErros.credor = 'Diga o que é a dívida, por exemplo "Empréstimo pessoal".';
    if (valorOriginal <= 0) novosErros.valorOriginal = 'Informe o valor total, maior que zero.';
    if (valorPago < 0 || (valorOriginal > 0 && valorPago > valorOriginal)) novosErros.valorPago = 'O valor pago fica entre zero e o valor total.';
    if (form.temJuros && (!Number.isFinite(juros) || juros < 0)) novosErros.jurosMensal = 'A taxa de juros não pode ser negativa.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.vencimento)) novosErros.vencimento = 'Escolha a data do vencimento.';
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    setErroGeral(null);
    try {
      await aoSalvar({
        credor: form.credor.trim(),
        valorOriginal,
        valorPago,
        temJuros: form.temJuros,
        jurosMensal: form.temJuros ? juros : 0,
        vencimento: form.vencimento,
        categoria: form.categoria,
      });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível salvar a dívida. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar dívida' : 'Nova dívida'}
      descricao="Para o que tem valor total e termina quando você quitar: empréstimo, cartão, acordo."
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            {inicial ? 'Salvar alterações' : 'Salvar dívida'}
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <Campo rotulo="Descrição" erro={erros.credor}>
          <Entrada
            value={form.credor}
            onChange={(evento) => atualizar('credor', evento.target.value)}
            placeholder="Ex.: Empréstimo pessoal"
            maxLength={120}
            data-autofoco
          />
        </Campo>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Valor total" erro={erros.valorOriginal}>
            <EntradaValor valor={form.valorOriginal} aoMudar={(texto) => atualizar('valorOriginal', texto)} destaque />
          </Campo>
          <Campo rotulo="Quanto já pagou" opcional erro={erros.valorPago}>
            <EntradaValor valor={form.valorPago} aoMudar={(texto) => atualizar('valorPago', texto)} />
          </Campo>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Vencimento" erro={erros.vencimento} ajuda="O próximo vencimento da parcela ou da dívida.">
            <Entrada type="date" value={form.vencimento} onChange={(evento) => atualizar('vencimento', evento.target.value)} />
          </Campo>
          <Campo rotulo="Categoria">
            <Selecao value={form.categoria} onChange={(evento) => atualizar('categoria', evento.target.value)}>
              {categorias.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>

        <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-4">
          <label className="flex min-h-11 items-center gap-3 font-semibold">
            <input
              type="checkbox"
              checked={form.temJuros}
              onChange={(evento) =>
                setForm((atual) => ({ ...atual, temJuros: evento.target.checked, jurosMensal: evento.target.checked ? atual.jurosMensal : '0' }))
              }
              className="size-5 accent-[var(--primary)]"
            />
            Esta dívida tem juros
          </label>
          {form.temJuros ? (
            <Campo rotulo="Juros ao mês (%)" erro={erros.jurosMensal}>
              <Entrada
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={form.jurosMensal}
                onChange={(evento) => atualizar('jurosMensal', evento.target.value)}
                className="max-w-[10rem]"
              />
            </Campo>
          ) : null}
        </div>

        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
