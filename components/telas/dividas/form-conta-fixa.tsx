'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { AreaTexto, Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor, textoDoValor } from '@/components/telas/campo-valor';
import {
  CATEGORIAS_CONTA_FIXA,
  alinharAoDiaDaSemana,
  descricaoPadraoContaFixa,
  lerDataLocal,
  paraChaveLocal,
  type ContaFixaTela,
  type DadosFormContaFixa,
  type FrequenciaContaFixa,
} from './regras';

/* Criar, editar ou duplicar uma conta fixa (água, luz, aluguel...). Mesmos campos e regras do app antigo: mensal
   sempre a cada 1 mês, semanal alinhada ao dia da semana e trimestral só aparece em contas antigas. */

export type RascunhoContaFixa = Partial<{
  credor: string;
  valor: number;
  categoria: string;
  frequencia: FrequenciaContaFixa;
  intervalo: number;
  observacoes: string;
}>;

const DIAS_SEMANA = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

type Erros = Partial<Record<'credor' | 'valor' | 'intervalo' | 'inicio', string>>;

function estadoInicial(inicial: ContaFixaTela | null, rascunho?: RascunhoContaFixa | null) {
  const hoje = paraChaveLocal(new Date());
  if (inicial) {
    const inicio = inicial.inicio ? inicial.inicio.slice(0, 10) : hoje;
    return {
      credor: inicial.credor,
      valor: textoDoValor(inicial.valor),
      categoria: inicial.categoria,
      frequencia: inicial.frequencia,
      intervalo: String(Math.max(1, inicial.intervalo || 1)),
      inicio,
      diaSemana: String(lerDataLocal(inicio)?.getDay() ?? new Date().getDay()),
      fim: inicial.fim ? inicial.fim.slice(0, 10) : '',
      observacoes: inicial.observacoes ?? '',
    };
  }
  const categoria = rascunho?.categoria || CATEGORIAS_CONTA_FIXA[0];
  return {
    credor: rascunho?.credor ?? descricaoPadraoContaFixa(categoria),
    valor: rascunho?.valor ? textoDoValor(rascunho.valor) : '',
    categoria,
    frequencia: rascunho?.frequencia ?? ('MONTHLY' as FrequenciaContaFixa),
    intervalo: String(Math.max(1, rascunho?.intervalo || 1)),
    inicio: hoje,
    diaSemana: String(new Date().getDay()),
    fim: '',
    observacoes: rascunho?.observacoes ?? '',
  };
}

export function FormContaFixa({
  aberto,
  aoFechar,
  inicial,
  rascunho,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Conta em edição (null = nova). */
  inicial: ContaFixaTela | null;
  /** Valores iniciais de uma conta nova (atalho de categoria ou duplicar). */
  rascunho?: RascunhoContaFixa | null;
  aoSalvar: (dados: DadosFormContaFixa) => Promise<void>;
}) {
  const [form, setForm] = React.useState(() => estadoInicial(inicial, rascunho));
  const [erros, setErros] = React.useState<Erros>({});
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const descricaoTocadaRef = React.useRef(false);
  const idForm = React.useId();

  React.useEffect(() => {
    if (!aberto) return;
    const estado = estadoInicial(inicial, rascunho);
    setForm(estado);
    setErros({});
    setErroGeral(null);
    descricaoTocadaRef.current = estado.credor.trim() !== descricaoPadraoContaFixa(estado.categoria);
  }, [aberto, inicial, rascunho]);

  const atualizar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) =>
    setForm((atual) => ({ ...atual, [campo]: valor }));

  const semanal = form.frequencia === 'WEEKLY';
  const mensal = form.frequencia === 'MONTHLY';
  const unidade = semanal ? 'semana(s)' : form.frequencia === 'YEARLY' ? 'ano(s)' : 'trimestre(s)';
  const categorias = CATEGORIAS_CONTA_FIXA.includes(form.categoria) ? CATEGORIAS_CONTA_FIXA : [form.categoria, ...CATEGORIAS_CONTA_FIXA];
  const frequencias: Array<{ valor: FrequenciaContaFixa; rotulo: string }> = [
    { valor: 'MONTHLY', rotulo: 'Todo mês' },
    { valor: 'WEEKLY', rotulo: 'Toda semana' },
    { valor: 'YEARLY', rotulo: 'Todo ano' },
    ...(form.frequencia === 'QUARTERLY' ? [{ valor: 'QUARTERLY' as const, rotulo: 'A cada trimestre' }] : []),
  ];

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const valor = lerValor(form.valor);
    const intervalo = Number(form.intervalo);
    const novosErros: Erros = {};
    if (!form.credor.trim()) novosErros.credor = 'Diga o que é a conta, por exemplo "Aluguel".';
    if (valor <= 0) novosErros.valor = 'Informe o valor, maior que zero.';
    if (!mensal && (!Number.isFinite(intervalo) || intervalo < 1)) novosErros.intervalo = 'Use um intervalo de pelo menos 1.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.inicio)) novosErros.inicio = 'Escolha a data da primeira cobrança.';
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    setErroGeral(null);
    try {
      await aoSalvar({
        credor: form.credor.trim(),
        valor,
        categoria: form.categoria,
        frequencia: form.frequencia,
        intervalo: mensal ? 1 : Math.floor(intervalo),
        inicio: form.inicio,
        fim: form.fim.trim(),
        observacoes: form.observacoes.trim(),
      });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível salvar a conta. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar conta fixa' : 'Nova conta fixa'}
      descricao="Para o que se repete: água, luz, internet, aluguel, assinaturas."
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            {inicial ? 'Salvar alterações' : 'Salvar conta fixa'}
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Categoria">
            <Selecao
              value={form.categoria}
              onChange={(evento) => {
                const categoria = evento.target.value;
                setForm((atual) => ({
                  ...atual,
                  categoria,
                  credor: descricaoTocadaRef.current ? atual.credor : descricaoPadraoContaFixa(categoria),
                }));
              }}
            >
              {categorias.map((categoria) => (
                <option key={categoria} value={categoria}>
                  {categoria}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Valor" erro={erros.valor}>
            <EntradaValor valor={form.valor} aoMudar={(texto) => atualizar('valor', texto)} destaque data-autofoco />
          </Campo>
        </div>

        <Campo rotulo="Descrição" erro={erros.credor}>
          <Entrada
            value={form.credor}
            onChange={(evento) => {
              descricaoTocadaRef.current = true;
              atualizar('credor', evento.target.value);
            }}
            placeholder="Ex.: Aluguel"
            maxLength={120}
          />
        </Campo>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Repete">
            <Selecao
              value={form.frequencia}
              onChange={(evento) => {
                const frequencia = evento.target.value as FrequenciaContaFixa;
                setForm((atual) => ({
                  ...atual,
                  frequencia,
                  intervalo: frequencia === 'MONTHLY' ? '1' : atual.intervalo,
                  inicio: frequencia === 'WEEKLY' ? alinharAoDiaDaSemana(atual.inicio, Number(atual.diaSemana)) : atual.inicio,
                }));
              }}
            >
              {frequencias.map((opcao) => (
                <option key={opcao.valor} value={opcao.valor}>
                  {opcao.rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>
          {!mensal ? (
            <Campo rotulo={`A cada quantas ${unidade}`} erro={erros.intervalo}>
              <Entrada
                type="number"
                inputMode="numeric"
                min={1}
                value={form.intervalo}
                onChange={(evento) => atualizar('intervalo', evento.target.value)}
                className="max-w-[8rem]"
              />
            </Campo>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Primeira cobrança" erro={erros.inicio}>
            <Entrada
              type="date"
              value={form.inicio}
              onChange={(evento) => {
                const inicio = evento.target.value;
                setForm((atual) => ({ ...atual, inicio, diaSemana: String(lerDataLocal(inicio)?.getDay() ?? atual.diaSemana) }));
              }}
            />
          </Campo>
          <Campo rotulo="Até" opcional ajuda="Deixe vazio se não tem data para acabar.">
            <Entrada type="date" value={form.fim} onChange={(evento) => atualizar('fim', evento.target.value)} />
          </Campo>
        </div>

        {semanal ? (
          <Campo rotulo="Dia da semana">
            <Selecao
              value={form.diaSemana}
              onChange={(evento) => {
                const diaSemana = evento.target.value;
                setForm((atual) => ({ ...atual, diaSemana, inicio: alinharAoDiaDaSemana(atual.inicio, Number(diaSemana)) }));
              }}
            >
              {DIAS_SEMANA.map((rotulo, indice) => (
                <option key={rotulo} value={String(indice)}>
                  {rotulo}
                </option>
              ))}
            </Selecao>
          </Campo>
        ) : null}

        <Campo rotulo="Observações" opcional>
          <AreaTexto
            value={form.observacoes}
            onChange={(evento) => atualizar('observacoes', evento.target.value)}
            rows={3}
            maxLength={300}
            placeholder="Ex.: vence junto com o condomínio"
            className="resize-none"
          />
        </Campo>

        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
