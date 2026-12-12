'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor, textoDoValor } from '@/components/telas/campo-valor';
import type { MetaTela } from '@/components/telas/tipos';

/* Criar ou editar uma meta: nome, quanto quer juntar, quanto já guardou e o prazo (opcional). */

export type DadosFormMeta = {
  nome: string;
  alvo: number;
  atual: number;
  /** AAAA-MM-DD ou vazio. */
  prazo: string;
};

type Erros = Partial<Record<'nome' | 'alvo', string>>;

function estadoInicial(inicial: MetaTela | null) {
  return {
    nome: inicial?.nome ?? '',
    alvo: inicial ? textoDoValor(inicial.alvo) : '',
    atual: inicial ? textoDoValor(inicial.atual) : '',
    prazo: inicial?.prazo ? inicial.prazo.slice(0, 10) : '',
  };
}

export function FormMeta({
  aberto,
  aoFechar,
  inicial,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** Meta em edição (null = nova). */
  inicial: MetaTela | null;
  aoSalvar: (dados: DadosFormMeta) => Promise<void>;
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

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    const alvo = lerValor(form.alvo);
    const novosErros: Erros = {};
    if (!form.nome.trim()) novosErros.nome = 'Dê um nome para a meta, por exemplo "Reserva de emergência".';
    if (alvo <= 0) novosErros.alvo = 'Informe quanto quer juntar, maior que zero.';
    setErros(novosErros);
    if (Object.keys(novosErros).length > 0) return;

    setSalvando(true);
    setErroGeral(null);
    try {
      await aoSalvar({ nome: form.nome.trim(), alvo, atual: lerValor(form.atual), prazo: form.prazo });
      aoFechar();
    } catch (falha) {
      setErroGeral(falha instanceof Error ? falha.message : 'Não foi possível salvar a meta. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      aberto={aberto}
      aoFechar={aoFechar}
      titulo={inicial ? 'Editar meta' : 'Nova meta'}
      descricao={inicial ? 'Atualize o valor guardado sempre que separar mais dinheiro.' : 'Diga quanto quer juntar e, se quiser, até quando.'}
      rodape={
        <>
          <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
            Cancelar
          </Botao>
          <Botao type="submit" form={idForm} carregando={salvando}>
            {inicial ? 'Salvar alterações' : 'Criar meta'}
          </Botao>
        </>
      }
    >
      <form id={idForm} onSubmit={enviar} className="space-y-5" noValidate>
        <Campo rotulo="Nome da meta" erro={erros.nome}>
          <Entrada
            value={form.nome}
            onChange={(evento) => atualizar('nome', evento.target.value)}
            placeholder="Ex.: Reserva de emergência"
            maxLength={120}
            data-autofoco
          />
        </Campo>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Quanto quer juntar" erro={erros.alvo}>
            <EntradaValor valor={form.alvo} aoMudar={(texto) => atualizar('alvo', texto)} destaque />
          </Campo>
          <Campo rotulo="Quanto já guardou" opcional>
            <EntradaValor valor={form.atual} aoMudar={(texto) => atualizar('atual', texto)} />
          </Campo>
        </div>
        <Campo rotulo="Prazo" opcional ajuda="A data em que você quer chegar ao valor.">
          <Entrada type="date" value={form.prazo} onChange={(evento) => atualizar('prazo', evento.target.value)} />
        </Campo>
        {erroGeral ? <Aviso tom="erro">{erroGeral}</Aviso> : null}
      </form>
    </Modal>
  );
}
