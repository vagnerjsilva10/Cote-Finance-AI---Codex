'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor, textoDoValor } from '@/components/telas/campo-valor';
import { TIPOS_INVESTIMENTO, lerPercentual, type DadosFormInvestimento, type InvestimentoTela } from './regras';

/* Criar ou editar um investimento: nome, tipo, carteira, quanto aplicou, quanto vale hoje e o rendimento esperado. */

type Erros = Partial<Record<'nome' | 'carteira' | 'investido' | 'rendimento', string>>;

export type CarteiraOpcao = { id: string; nome: string };

function estadoInicial(inicial: InvestimentoTela | null, carteiras: CarteiraOpcao[]) {
  return {
    nome: inicial?.nome ?? '',
    tipo: inicial?.tipo ?? TIPOS_INVESTIMENTO[0],
    carteiraId: inicial ? carteiras.find((carteira) => carteira.nome === inicial.carteira)?.id ?? '' : carteiras[0]?.id ?? '',
    investido: inicial ? textoDoValor(inicial.investido) : '',
    atual: inicial ? textoDoValor(inicial.atual) : '',
    rendimento: inicial && inicial.rendimentoAnual > 0 ? String(inicial.rendimentoAnual).replace('.', ',') : '',
  };
}

export function FormInvestimento({
  aberto,
  aoFechar,
  inicial,
  carteiras,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Investimento em edição (null = novo). */
  inicial: InvestimentoTela | null;
  carteiras: CarteiraOpcao[];
  aoSalvar: (dados: DadosFormInvestimento) => Promise<void>;
}) {
  const [form, setForm] = React.useState(() => estadoInicial(inicial, carteiras));
  const [erros, setErros] = React.useState<Erros>({});
  const [erroGeral, setErroGeral] = React.useState<string | null>(null);
  const [salvando, setSalvando] = React.useState(false);
  const idForm = React.useId();
  const tipos = inicial && !TIPOS_INVESTIMENTO.includes(inicial.tipo) ? [...TIPOS_INVESTIMENTO, inicial.tipo] : TIPOS_INVESTIMENTO;
  const carteiraAtualSumiu = Boolean(inicial && !carteiras.some((carteira) => carteira.nome === inicial.carteira));

  React.useEffect(() => {
    if (!aberto) return;
    setForm(estadoInicial(inicial, carteiras));
    setErros({});
    setErroGeral(null);
    // Só ao abrir: a lista de carteiras mudar com o modal aberto não deve apagar o que a pessoa escolheu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, inicial]);

  const atualizar = <K extends keyof typeof form>(campo: K, valor: (typeof form)[K]) =>
    setForm((atual) => ({ ...atual, [campo]: valor }));

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const investido = lerValor(form.investido);
    const rendimento = lerPercentual(form.rendimento);
    const novosErros: Erros = {};
    if (!form.nome.trim()) novosErros.nome = 'Dê um nome para o investimento, por exemplo "Reserva no CDB".';
    if (!inicial && !form.carteiraId) novosErros.carteira = 'Escolha em qual carteira o investimento está.';
    if (investido <= 0) novosErros.investido = 'Informe quanto aplicou, maior que zero.';
    if (Number.isNaN(rendimento)) novosErros.rendimento = 'Use só números, por exemplo 10,5.';
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    setErroGeral(null);
    try {
      await aoSalvar({
        nome: form.nome.trim(),
        tipo: form.tipo,
        carteiraId: form.carteiraId,
        investido,
        atual: form.atual.trim() ? lerValor(form.atual) : investido,
        rendimentoAnual: rendimento,
      });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível salvar o investimento. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar investimento' : 'Novo investimento'}
      descricao={
        inicial ? 'Atualize o valor de hoje sempre que olhar o extrato.' : 'Registre quanto aplicou e onde o dinheiro está.'
      }
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            {inicial ? 'Salvar alterações' : 'Registrar investimento'}
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <Campo rotulo="Nome" erro={erros.nome}>
          <Entrada
            value={form.nome}
            onChange={(evento) => atualizar('nome', evento.target.value)}
            placeholder="Ex.: Reserva no CDB"
            maxLength={120}
            data-autofoco
          />
        </Campo>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Tipo">
            <Selecao value={form.tipo} onChange={(evento) => atualizar('tipo', evento.target.value)}>
              {tipos.map((tipo) => (
                <option key={tipo} value={tipo}>
                  {tipo}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo
            rotulo="Carteira"
            erro={erros.carteira}
            ajuda={carteiraAtualSumiu && !form.carteiraId ? `Hoje está em "${inicial?.carteira}". Deixe assim para manter.` : undefined}
          >
            <Selecao value={form.carteiraId} onChange={(evento) => atualizar('carteiraId', evento.target.value)}>
              {inicial && carteiraAtualSumiu ? <option value="">Manter como está</option> : null}
              {!inicial && carteiras.length === 0 ? <option value="">Nenhuma carteira criada</option> : null}
              {carteiras.map((carteira) => (
                <option key={carteira.id} value={carteira.id}>
                  {carteira.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Quanto aplicou" erro={erros.investido}>
            <EntradaValor valor={form.investido} aoMudar={(texto) => atualizar('investido', texto)} destaque />
          </Campo>
          <Campo rotulo="Quanto vale hoje" opcional ajuda="Em branco, usamos o valor aplicado.">
            <EntradaValor valor={form.atual} aoMudar={(texto) => atualizar('atual', texto)} />
          </Campo>
        </div>
        <Campo rotulo="Rendimento esperado ao ano (%)" opcional erro={erros.rendimento}>
          <Entrada
            inputMode="decimal"
            value={form.rendimento}
            onChange={(evento) => atualizar('rendimento', evento.target.value.replace(/[^\d.,]/g, ''))}
            placeholder="Ex.: 10,5"
            maxLength={8}
          />
        </Campo>
        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
