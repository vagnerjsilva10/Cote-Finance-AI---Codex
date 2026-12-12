'use client';

import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { OBJETIVOS_CONTA, VOLUMES_LANCAMENTOS, type PreferenciasConfig } from './regras';

/** Lista com o valor gravado incluído, caso ele não esteja entre as opções de hoje. */
function opcoesCom(lista: string[], atual: string) {
  return atual && !lista.includes(atual) ? [...lista, atual] : lista;
}

/** Preferências da conta financeira aberta: nome, objetivo, volume de lançamentos e sugestões da IA. */
export function SecaoPreferencias({
  preferencias,
  aoSalvar,
}: {
  preferencias: PreferenciasConfig;
  aoSalvar: (dados: PreferenciasConfig) => Promise<void>;
}) {
  const [dados, setDados] = React.useState(preferencias);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [erroNome, setErroNome] = React.useState<string | null>(null);
  const [salvoEm, setSalvoEm] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDados(preferencias);
  }, [preferencias]);

  const alterado =
    dados.nomeConta.trim() !== preferencias.nomeConta.trim() ||
    dados.objetivo !== preferencias.objetivo ||
    dados.volume !== preferencias.volume ||
    dados.sugestoesIa !== preferencias.sugestoesIa;

  const mudar = (parcial: Partial<PreferenciasConfig>) => {
    setDados((atual) => ({ ...atual, ...parcial }));
    setSalvoEm(null);
  };

  const salvar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    setErro(null);
    if (!dados.nomeConta.trim()) {
      setErroNome('Dê um nome para a conta financeira.');
      return;
    }
    setErroNome(null);
    setSalvando(true);
    try {
      await aoSalvar({ ...dados, nomeConta: dados.nomeConta.trim() });
      setSalvoEm(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }));
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível salvar as preferências.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao como="section" aria-labelledby="titulo-preferencias">
      <CartaoCabecalho
        id="titulo-preferencias"
        titulo="Preferências da conta financeira"
        descricao="Valem para a conta financeira aberta agora."
      />
      <form onSubmit={salvar} className="mt-5 space-y-4" noValidate>
        <Campo rotulo="Nome da conta financeira" erro={erroNome} ajuda={erroNome ? undefined : 'Aparece no seletor de contas, no topo.'}>
          <Entrada
            value={dados.nomeConta}
            onChange={(evento) => {
              mudar({ nomeConta: evento.target.value });
              setErroNome(null);
            }}
            maxLength={80}
            placeholder="Ex.: Casa, Empresa ou Viagem"
          />
        </Campo>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Seu objetivo principal">
            <Selecao value={dados.objetivo} onChange={(evento) => mudar({ objetivo: evento.target.value })}>
              {!dados.objetivo ? <option value="">Escolha um objetivo</option> : null}
              {opcoesCom(OBJETIVOS_CONTA, dados.objetivo).map((opcao) => (
                <option key={opcao} value={opcao}>
                  {opcao}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Lançamentos por mês">
            <Selecao value={dados.volume} onChange={(evento) => mudar({ volume: evento.target.value })}>
              {!dados.volume ? <option value="">Escolha uma faixa</option> : null}
              {opcoesCom(VOLUMES_LANCAMENTOS, dados.volume).map((opcao) => (
                <option key={opcao} value={opcao}>
                  {opcao}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] px-4 py-3 text-[0.95rem]">
          <input
            type="checkbox"
            checked={dados.sugestoesIa}
            onChange={(evento) => mudar({ sugestoesIa: evento.target.checked })}
            className="size-5 shrink-0 accent-[var(--primary)]"
          />
          Quero receber sugestões da IA sobre os meus gastos
        </label>

        {erro ? (
          <Aviso tom="erro" titulo="Não deu para salvar">
            {erro}
          </Aviso>
        ) : null}
        {salvoEm ? <Aviso tom="sucesso" titulo={`Preferências salvas às ${salvoEm}.`} /> : null}

        <div className="flex justify-end">
          <Botao type="submit" carregando={salvando} disabled={!alterado}>
            Salvar preferências
          </Botao>
        </div>
      </form>
    </Cartao>
  );
}
