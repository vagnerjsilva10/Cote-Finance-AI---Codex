'use client';

import * as React from 'react';
import { ArrowDownRight, ArrowLeftRight, ArrowUpRight, Camera } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/ui/modal';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Aviso } from '@/components/ui/aviso';
import type { LancamentoTela, TipoLancamento } from '@/components/telas/tipos';
import { chaveDia, paraData } from '@/components/telas/formatos';
import {
  CATEGORIAS_ENTRADA,
  CATEGORIAS_SAIDA,
  CATEGORIAS_TRANSFERENCIA,
  FORMAS_PAGAMENTO,
} from '@/components/telas/categorias';

export type DadosFormLancamento = {
  tipo: TipoLancamento;
  valor: number;
  descricao: string;
  categoria: string;
  /** AAAA-MM-DD */
  data: string;
  carteira: string;
  carteiraDestino: string;
  formaPagamento: string;
  comprovanteUrl: string | null;
  /** Só para entradas novas: cria uma regra de recorrência em vez de um lançamento único. */
  recorrente: boolean;
  frequencia: 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  fimRecorrencia: string;
};

export type LeituraComprovante = {
  amount: number | null;
  date: string | null;
  description: string | null;
  receiptUrl: string | null;
};

const CARTEIRA_PADRAO = 'Carteira principal';

const TIPOS: Array<{ valor: TipoLancamento; rotulo: string; icone: typeof ArrowDownRight }> = [
  { valor: 'expense', rotulo: 'Saída', icone: ArrowDownRight },
  { valor: 'income', rotulo: 'Entrada', icone: ArrowUpRight },
  { valor: 'transfer', rotulo: 'Transferência', icone: ArrowLeftRight },
];

function categoriasDoTipo(tipo: TipoLancamento) {
  if (tipo === 'income') return CATEGORIAS_ENTRADA;
  if (tipo === 'transfer') return CATEGORIAS_TRANSFERENCIA;
  return CATEGORIAS_SAIDA;
}

function categoriaPadrao(tipo: TipoLancamento) {
  if (tipo === 'income') return 'Salário';
  if (tipo === 'transfer') return 'Outros';
  return 'Alimentação';
}

export function mascararValor(texto: string) {
  const digitos = texto.replace(/\D/g, '').slice(0, 13);
  if (!digitos) return '';
  return (Number(digitos) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function lerValor(texto: string) {
  const digitos = texto.replace(/\D/g, '');
  return digitos ? Number(digitos) / 100 : 0;
}

function valorParaTexto(valor: number) {
  return valor > 0 ? valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}

function estadoInicial(inicial: LancamentoTela | null, carteiras: string[], rascunho?: Partial<DadosFormLancamento>) {
  const carteiraDoRascunho = rascunho?.carteira && carteiras.includes(rascunho.carteira) ? rascunho.carteira : null;
  const carteira = inicial?.carteira || carteiraDoRascunho || carteiras[0] || CARTEIRA_PADRAO;
  const destinoDoRascunho =
    rascunho?.carteiraDestino && rascunho.carteiraDestino !== carteira && carteiras.includes(rascunho.carteiraDestino)
      ? rascunho.carteiraDestino
      : null;
  const tipo = inicial?.tipo ?? rascunho?.tipo ?? 'expense';
  const data = inicial ? chaveDia(paraData(inicial.data) ?? new Date()) : chaveDia(new Date());
  return {
    tipo,
    valorTexto: inicial ? valorParaTexto(inicial.valor) : '',
    descricao: inicial?.descricao ?? rascunho?.descricao ?? '',
    categoria: inicial?.categoria ?? rascunho?.categoria ?? categoriaPadrao(tipo),
    data,
    carteira,
    carteiraDestino: inicial?.carteiraDestino || destinoDoRascunho || carteiras.find((nome) => nome !== carteira) || '',
    formaPagamento: inicial?.formaPagamento || (tipo === 'transfer' ? 'Transferência bancária' : 'PIX'),
    comprovanteUrl: null as string | null,
    recorrente: !inicial && tipo === 'income' ? Boolean(rascunho?.recorrente) : false,
    frequencia: (rascunho?.frequencia || 'MONTHLY') as DadosFormLancamento['frequencia'],
    fimRecorrencia: '',
  };
}

export function FormLancamento({
  aberto,
  aoFechar,
  inicial,
  rascunho,
  carteiras,
  aoSalvar,
  aoSugerirCategoria,
  aoLerComprovante,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Lançamento em edição (null = novo). */
  inicial: LancamentoTela | null;
  rascunho?: Partial<DadosFormLancamento>;
  carteiras: string[];
  aoSalvar: (dados: DadosFormLancamento) => Promise<void>;
  aoSugerirCategoria?: (descricao: string) => Promise<string | null>;
  aoLerComprovante?: (arquivo: File) => Promise<LeituraComprovante>;
}) {
  const [form, setForm] = React.useState(() => estadoInicial(inicial, carteiras, rascunho));
  const [erros, setErros] = React.useState<Partial<Record<'valor' | 'descricao' | 'carteiraDestino' | 'data', string>>>({});
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const [lendoComprovante, setLendoComprovante] = React.useState(false);
  const categoriaTocadaRef = React.useRef(false);
  const arquivoRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!aberto) return;
    setForm(estadoInicial(inicial, carteiras, rascunho));
    setErros({});
    setErroGeral(null);
    categoriaTocadaRef.current = Boolean(inicial);
    // Só ao abrir: as listas mudarem com o modal aberto não deve apagar o que a pessoa digitou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, inicial]);

  const atualizar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) =>
    setForm((atual) => ({ ...atual, [campo]: valor }));

  const trocarTipo = (tipo: TipoLancamento) => {
    setForm((atual) => ({
      ...atual,
      tipo,
      categoria: categoriasDoTipo(tipo).includes(atual.categoria) ? atual.categoria : categoriaPadrao(tipo),
      formaPagamento: tipo === 'transfer' ? 'Transferência bancária' : atual.formaPagamento === 'Transferência bancária' ? 'PIX' : atual.formaPagamento,
      recorrente: tipo === 'income' ? atual.recorrente : false,
    }));
  };

  const listaCategorias = React.useMemo(() => {
    const base = categoriasDoTipo(form.tipo);
    return base.includes(form.categoria) ? base : [form.categoria, ...base];
  }, [form.categoria, form.tipo]);

  const listaCarteiras = React.useMemo(() => {
    const nomes = carteiras.length > 0 ? carteiras : [CARTEIRA_PADRAO];
    return nomes.includes(form.carteira) ? nomes : [form.carteira, ...nomes];
  }, [carteiras, form.carteira]);

  const sugerirCategoria = async () => {
    if (!aoSugerirCategoria || categoriaTocadaRef.current || form.tipo === 'transfer' || form.descricao.trim().length < 3) return;
    try {
      const sugestao = await aoSugerirCategoria(form.descricao);
      if (sugestao && categoriasDoTipo(form.tipo).includes(sugestao) && !categoriaTocadaRef.current) {
        atualizar('categoria', sugestao);
      }
    } catch {
      // Sugestão é opcional.
    }
  };

  const lerComprovante = async (arquivo: File | undefined) => {
    if (!arquivo || !aoLerComprovante) return;
    setLendoComprovante(true);
    setErroGeral(null);
    try {
      const leitura = await aoLerComprovante(arquivo);
      setForm((atual) => ({
        ...atual,
        valorTexto: typeof leitura.amount === 'number' && leitura.amount > 0 ? valorParaTexto(leitura.amount) : atual.valorTexto,
        data: leitura.date || atual.data,
        descricao: leitura.description || atual.descricao,
        comprovanteUrl: leitura.receiptUrl || atual.comprovanteUrl,
      }));
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível ler o comprovante.');
    } finally {
      setLendoComprovante(false);
      if (arquivoRef.current) arquivoRef.current.value = '';
    }
  };

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const valor = lerValor(form.valorTexto);
    const novosErros: typeof erros = {};
    if (valor <= 0) novosErros.valor = 'Informe um valor maior que zero.';
    if (!form.descricao.trim()) novosErros.descricao = 'Descreva o lançamento, por exemplo "Mercado".';
    if (!form.data) novosErros.data = 'Escolha a data.';
    if (form.tipo === 'transfer') {
      if (!form.carteiraDestino.trim()) novosErros.carteiraDestino = 'Escolha a carteira de destino.';
      else if (form.carteiraDestino === form.carteira) novosErros.carteiraDestino = 'A origem e o destino precisam ser diferentes.';
    }
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    setErroGeral(null);
    try {
      await aoSalvar({
        tipo: form.tipo,
        valor,
        descricao: form.descricao.trim(),
        categoria: form.categoria,
        data: form.data,
        carteira: form.carteira,
        carteiraDestino: form.tipo === 'transfer' ? form.carteiraDestino : '',
        formaPagamento: form.formaPagamento,
        comprovanteUrl: form.comprovanteUrl,
        recorrente: !inicial && form.tipo === 'income' && form.recorrente,
        frequencia: form.frequencia,
        fimRecorrencia: form.fimRecorrencia,
      });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  const idForm = React.useId();

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar lançamento' : 'Novo lançamento'}
      descricao={inicial ? 'Altere o que precisar e salve.' : 'Anote um gasto, um recebimento ou uma transferência entre carteiras.'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            {inicial ? 'Salvar alterações' : 'Salvar lançamento'}
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <fieldset>
          <legend className="cj-campo-rotulo mb-2">Tipo</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo do lançamento">
            {TIPOS.map((tipo) => {
              const Icone = tipo.icone;
              const ativo = form.tipo === tipo.valor;
              return (
                <button
                  key={tipo.valor}
                  type="button"
                  role="radio"
                  aria-checked={ativo}
                  onClick={() => trocarTipo(tipo.valor)}
                  className={cn(
                    'flex min-h-12 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border px-2 text-[0.92rem] font-semibold transition',
                    ativo
                      ? 'border-[var(--primary)] bg-[color:var(--primary-soft)] text-[var(--primary-strong)]'
                      : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:border-[var(--text-muted)]'
                  )}
                >
                  <Icone size={16} aria-hidden="true" />
                  {tipo.rotulo}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Valor" erro={erros.valor}>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-[var(--text-secondary)]" aria-hidden="true">
                R$
              </span>
              <Entrada
                inputMode="numeric"
                autoComplete="off"
                placeholder="0,00"
                value={form.valorTexto}
                onChange={(evento) => atualizar('valorTexto', mascararValor(evento.target.value))}
                className="pl-12 text-[1.1rem] font-bold"
                data-autofoco
              />
            </div>
          </Campo>
          <Campo rotulo="Data" erro={erros.data}>
            <Entrada type="date" value={form.data} onChange={(evento) => atualizar('data', evento.target.value)} />
          </Campo>
        </div>

        <Campo rotulo="Descrição" erro={erros.descricao}>
          <Entrada
            value={form.descricao}
            onChange={(evento) => atualizar('descricao', evento.target.value)}
            onBlur={() => void sugerirCategoria()}
            placeholder={form.tipo === 'income' ? 'Ex.: Salário de dezembro' : 'Ex.: Mercado do mês'}
            maxLength={140}
          />
        </Campo>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Categoria">
            <Selecao
              value={form.categoria}
              onChange={(evento) => {
                categoriaTocadaRef.current = true;
                atualizar('categoria', evento.target.value);
              }}
            >
              {listaCategorias.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Forma de pagamento">
            <Selecao value={form.formaPagamento} onChange={(evento) => atualizar('formaPagamento', evento.target.value)}>
              {FORMAS_PAGAMENTO.map((forma) => (
                <option key={forma} value={forma}>
                  {forma}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo={form.tipo === 'transfer' ? 'Sai da carteira' : 'Carteira'}>
            <Selecao value={form.carteira} onChange={(evento) => atualizar('carteira', evento.target.value)}>
              {listaCarteiras.map((nome) => (
                <option key={nome} value={nome}>
                  {nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          {form.tipo === 'transfer' ? (
            <Campo rotulo="Vai para a carteira" erro={erros.carteiraDestino}>
              <Selecao value={form.carteiraDestino} onChange={(evento) => atualizar('carteiraDestino', evento.target.value)}>
                <option value="">Escolha</option>
                {listaCarteiras
                  .filter((nome) => nome !== form.carteira)
                  .map((nome) => (
                    <option key={nome} value={nome}>
                      {nome}
                    </option>
                  ))}
              </Selecao>
            </Campo>
          ) : null}
        </div>

        {!inicial && form.tipo === 'income' ? (
          <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-4">
            <label className="flex min-h-11 items-center gap-3 font-semibold">
              <input
                type="checkbox"
                checked={form.recorrente}
                onChange={(evento) => atualizar('recorrente', evento.target.checked)}
                className="size-5 accent-[var(--primary)]"
              />
              Esta entrada se repete (salário, aluguel recebido...)
            </label>
            {form.recorrente ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Campo rotulo="Repete">
                  <Selecao
                    value={form.frequencia}
                    onChange={(evento) => atualizar('frequencia', evento.target.value as DadosFormLancamento['frequencia'])}
                  >
                    <option value="WEEKLY">Toda semana</option>
                    <option value="MONTHLY">Todo mês</option>
                    <option value="YEARLY">Todo ano</option>
                  </Selecao>
                </Campo>
                <Campo rotulo="Até" opcional>
                  <Entrada type="date" value={form.fimRecorrencia} onChange={(evento) => atualizar('fimRecorrencia', evento.target.value)} />
                </Campo>
              </div>
            ) : null}
          </div>
        ) : null}

        {aoLerComprovante ? (
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={arquivoRef}
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              id={`${idForm}-comprovante`}
              onChange={(evento) => void lerComprovante(evento.target.files?.[0])}
            />
            <Botao variante="fantasma" tamanho="sm" icone={Camera} carregando={lendoComprovante} onClick={() => arquivoRef.current?.click()}>
              {lendoComprovante ? 'Lendo comprovante...' : 'Preencher com foto do comprovante'}
            </Botao>
            {form.comprovanteUrl ? <span className="text-[0.88rem] font-semibold text-[var(--success)]">Comprovante anexado</span> : null}
          </div>
        ) : null}

        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
