'use client';

/* Boas-vindas da conta nova. Mesmos dados e rotas do onboarding do app antigo:
   POST /api/onboarding (workspaceName, objective, financialProfile, desiredPlan, aiSuggestionsEnabled) e
   PATCH /api/onboarding ({ dismissed: true }) para "Agora não". */

import * as React from 'react';
import { Check } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada } from '@/components/ui/campo';
import { Aviso } from '@/components/ui/aviso';
import { cn } from '@/lib/utils';
import { useSessao } from '@/components/app/sessao/provedor-sessao';

const OBJETIVOS = [
  'Organizar meus gastos',
  'Economizar mais dinheiro',
  'Sair das dívidas',
  'Acompanhar investimentos',
  'Ter mais controle financeiro',
];

const VOLUMES = ['Até 20 lançamentos', '20 a 50 lançamentos', '50 a 100 lançamentos', 'Mais de 100 lançamentos'];

const PLANOS = [
  { codigo: 'FREE', nome: 'Free', texto: 'Grátis, para começar.' },
  { codigo: 'PRO', nome: 'Pro', texto: 'Lançamentos ilimitados, relatórios e WhatsApp.' },
  { codigo: 'PREMIUM', nome: 'Premium', texto: 'IA sem limite mensal e previsões.' },
] as const;

function OpcaoCartao({
  selecionada,
  aoEscolher,
  titulo,
  texto,
}: {
  selecionada: boolean;
  aoEscolher: () => void;
  titulo: string;
  texto?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selecionada}
      onClick={aoEscolher}
      className={cn(
        'flex min-h-14 w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left transition',
        selecionada
          ? 'border-[var(--primary)] bg-[color:var(--primary-soft)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
      )}
    >
      <span>
        <span className="block font-semibold">{titulo}</span>
        {texto ? <span className="block text-[0.88rem] text-[var(--text-secondary)]">{texto}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full border',
          selecionada ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--text-on-primary)]' : 'border-[var(--border-strong)]'
        )}
      >
        {selecionada ? <Check size={14} /> : null}
      </span>
    </button>
  );
}

export function OnboardingModal() {
  const { onboardingPendente, fecharOnboarding, obterCabecalhos, recarregarShell, irParaCheckout, workspaces, workspaceAtivoId } =
    useSessao();
  const [passo, setPasso] = React.useState(0);
  const [nomeConta, setNomeConta] = React.useState('');
  const [objetivo, setObjetivo] = React.useState(OBJETIVOS[0]);
  const [volume, setVolume] = React.useState(VOLUMES[1]);
  const [sugestoesIa, setSugestoesIa] = React.useState(true);
  const [plano, setPlano] = React.useState<'FREE' | 'PRO' | 'PREMIUM'>('FREE');
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!onboardingPendente || nomeConta) return;
    const atual = workspaces.find((item) => item.id === workspaceAtivoId);
    setNomeConta(atual?.name || 'Minha Conta');
  }, [nomeConta, onboardingPendente, workspaceAtivoId, workspaces]);

  const dispensar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await fetch('/api/onboarding', {
        method: 'PATCH',
        headers: await obterCabecalhos(true),
        body: JSON.stringify({ dismissed: true }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        throw new Error(typeof dados?.error === 'string' ? dados.error : `Não foi possível salvar (HTTP ${resposta.status}).`);
      }
      fecharOnboarding();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar agora.');
    } finally {
      setSalvando(false);
    }
  };

  const concluir = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await fetch('/api/onboarding', {
        method: 'POST',
        headers: await obterCabecalhos(true),
        body: JSON.stringify({
          workspaceName: nomeConta.trim() || 'Minha Conta',
          objective: objetivo,
          financialProfile: volume,
          desiredPlan: plano,
          aiSuggestionsEnabled: sugestoesIa,
        }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        throw new Error(typeof dados?.error === 'string' ? dados.error : `Não foi possível concluir (HTTP ${resposta.status}).`);
      }
      fecharOnboarding();
      await recarregarShell();
      if (dados?.upgradeRequired) {
        if (dados?.desiredPlan === 'PRO') irParaCheckout('Pro Mensal');
        if (dados?.desiredPlan === 'PREMIUM') irParaCheckout('Premium Mensal');
      }
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir agora.');
    } finally {
      setSalvando(false);
    }
  };

  const titulos = ['Boas-vindas ao Cote Finance AI', 'Como você vai usar o app?', 'Escolha seu plano'];

  return (
    <Modal
      aberto={onboardingPendente}
      aoFechar={() => void dispensar()}
      titulo={titulos[passo]}
      descricao={`Passo ${passo + 1} de 3. Leva menos de um minuto.`}
      rodape={
        <>
          {passo === 0 ? (
            <Botao variante="texto" onClick={() => void dispensar()} disabled={salvando}>
              Agora não
            </Botao>
          ) : (
            <Botao variante="fantasma" onClick={() => setPasso((atual) => atual - 1)} disabled={salvando}>
              Voltar
            </Botao>
          )}
          {passo < 2 ? (
            <Botao onClick={() => setPasso((atual) => atual + 1)}>Continuar</Botao>
          ) : (
            <Botao onClick={() => void concluir()} carregando={salvando}>
              {plano === 'FREE' ? 'Começar a usar' : 'Continuar para o pagamento'}
            </Botao>
          )}
        </>
      }
    >
      <div className="space-y-5">
        {passo === 0 ? (
          <>
            <Campo rotulo="Nome desta conta financeira" ajuda="Por exemplo: Casa, Família Silva ou Meu negócio.">
              <Entrada value={nomeConta} onChange={(evento) => setNomeConta(evento.target.value)} maxLength={60} />
            </Campo>
            <fieldset className="space-y-2">
              <legend className="cj-campo-rotulo mb-2">Qual é o seu principal objetivo?</legend>
              {OBJETIVOS.map((item) => (
                <OpcaoCartao key={item} titulo={item} selecionada={objetivo === item} aoEscolher={() => setObjetivo(item)} />
              ))}
            </fieldset>
          </>
        ) : null}
        {passo === 1 ? (
          <>
            <fieldset className="space-y-2">
              <legend className="cj-campo-rotulo mb-2">Quantos lançamentos você faz por mês?</legend>
              {VOLUMES.map((item) => (
                <OpcaoCartao key={item} titulo={item} selecionada={volume === item} aoEscolher={() => setVolume(item)} />
              ))}
            </fieldset>
            <label className="flex min-h-11 items-center gap-3 text-[0.95rem]">
              <input
                type="checkbox"
                checked={sugestoesIa}
                onChange={(evento) => setSugestoesIa(evento.target.checked)}
                className="size-5 accent-[var(--primary)]"
              />
              Quero receber sugestões da IA sobre os meus gastos
            </label>
          </>
        ) : null}
        {passo === 2 ? (
          <fieldset className="space-y-2">
            <legend className="cj-campo-rotulo mb-2">Você pode mudar de plano quando quiser.</legend>
            {PLANOS.map((item) => (
              <OpcaoCartao
                key={item.codigo}
                titulo={item.nome}
                texto={item.texto}
                selecionada={plano === item.codigo}
                aoEscolher={() => setPlano(item.codigo)}
              />
            ))}
          </fieldset>
        ) : null}
        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      </div>
    </Modal>
  );
}
