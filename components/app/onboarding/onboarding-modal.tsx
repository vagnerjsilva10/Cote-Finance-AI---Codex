'use client';

/* Primeiro acesso: em 5 passos curtos a conta já sai com os números de verdade.
   1. objetivo e nome da conta          → POST /api/onboarding (no fim)
   2. onde está o dinheiro hoje         → POST /api/wallets (com o tipo e o saldo de cada carteira)
   3. quanto entra por mês e em que dia → POST /api/recurrence-rules (entrada que se repete)
   4. contas fixas do mês               → POST /api/recurring-debts
   5. como registrar o dia a dia        → leva para o WhatsApp, a importação de extrato ou o novo lançamento
   Cada passo grava ao avançar, então sair no meio não perde o que já foi feito. "Agora não" usa
   PATCH /api/onboarding ({ dismissed: true }), e o mapa "Como começar" do Início continua mostrando o que falta. */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, FileUp, MessageCircle, PenLine, Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada, Selecao } from '@/components/ui/campo';
import { Aviso } from '@/components/ui/aviso';
import { cn } from '@/lib/utils';
import { useSessao } from '@/components/app/sessao/provedor-sessao';
import { OBJETIVOS_CONTA } from '@/components/telas/configuracoes/regras';
import { EntradaValor, lerValor } from '@/components/telas/campo-valor';
import { formatarMoeda } from '@/components/telas/formatos';
import { tipoCarteiraPeloNome, type TipoCarteira } from '@/lib/tipo-carteira';

const TOTAL_PASSOS = 5;
const FUSO = 'America/Sao_Paulo';

type LinhaCarteira = { chave: string; nome: string; tipo: TipoCarteira; saldo: string };
type LinhaConta = { chave: string; nome: string; categoria: string; marcada: boolean; valor: string; dia: string; livre: boolean };
type Destino = 'whatsapp' | 'extrato' | 'manual';

const CONTAS_COMUNS: Array<{ nome: string; categoria: string; dia: number }> = [
  { nome: 'Aluguel ou condomínio', categoria: 'Moradia', dia: 5 },
  { nome: 'Luz', categoria: 'Moradia', dia: 10 },
  { nome: 'Água', categoria: 'Moradia', dia: 15 },
  { nome: 'Internet e celular', categoria: 'Moradia', dia: 10 },
  { nome: 'Escola ou curso', categoria: 'Educação', dia: 10 },
  { nome: 'Plano de saúde', categoria: 'Saúde', dia: 10 },
  { nome: 'Academia', categoria: 'Saúde', dia: 5 },
  { nome: 'Streaming e assinaturas', categoria: 'Lazer', dia: 15 },
];

const DIAS = Array.from({ length: 31 }, (_, i) => String(i + 1));

let contadorChave = 0;
const novaChave = () => `l${++contadorChave}`;

function hojeBrasilia() {
  const [ano, mes, dia] = new Date().toLocaleDateString('en-CA', { timeZone: FUSO }).split('-').map(Number);
  return { ano, mes, dia };
}

/** Próxima data (AAAA-MM-DD) com esse dia do mês, a partir de hoje. */
function proximaData(dia: number) {
  const hoje = hojeBrasilia();
  let ano = hoje.ano;
  let mes = hoje.mes;
  if (dia < hoje.dia) {
    mes += 1;
    if (mes > 12) {
      mes = 1;
      ano += 1;
    }
  }
  const ultimo = new Date(ano, mes, 0).getDate();
  return `${ano}-${String(mes).padStart(2, '0')}-${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
}

function OpcaoCartao({
  selecionada,
  aoEscolher,
  titulo,
  texto,
  icone,
}: {
  selecionada: boolean;
  aoEscolher: () => void;
  titulo: string;
  texto?: string;
  icone?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selecionada}
      onClick={aoEscolher}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left transition',
        selecionada ? 'border-[var(--primary)] bg-[color:var(--primary-soft)]' : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
      )}
    >
      {icone ? (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-card)] text-[var(--primary-strong)]" aria-hidden="true">
          {icone}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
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

function Progresso({ passo }: { passo: number }) {
  return (
    <ol className="mb-5 flex gap-1.5" aria-label={`Passo ${passo + 1} de ${TOTAL_PASSOS}`}>
      {Array.from({ length: TOTAL_PASSOS }).map((_, indice) => (
        <li
          key={indice}
          className={cn('h-1.5 flex-1 rounded-full', indice <= passo ? 'bg-[var(--primary)]' : 'bg-[var(--bg-secondary)]')}
          aria-current={indice === passo ? 'step' : undefined}
        />
      ))}
    </ol>
  );
}

async function lerErro(resposta: Response, padrao: string) {
  const dados = await resposta.json().catch(() => ({}));
  if (typeof dados?.error === 'string' && dados.error) return dados.error;
  if (typeof dados?.message === 'string' && dados.message) return dados.message;
  return `${padrao} (HTTP ${resposta.status}).`;
}

function BotaoAdicionar({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-default)] px-3 text-[0.9rem] font-semibold text-[var(--text-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary-strong)]"
    >
      <Plus size={15} aria-hidden="true" />
      {children}
    </button>
  );
}

export function OnboardingModal() {
  const router = useRouter();
  const { onboardingPendente, fecharOnboarding, obterCabecalhos, recarregarShell, workspaces, workspaceAtivoId, shell } = useSessao();
  const [passo, setPasso] = React.useState(0);
  const [nomeConta, setNomeConta] = React.useState('');
  const [objetivo, setObjetivo] = React.useState(OBJETIVOS_CONTA[0]);
  const [carteiras, setCarteiras] = React.useState<LinhaCarteira[]>([{ chave: novaChave(), nome: 'Conta do banco', tipo: 'BANK', saldo: '' }]);
  const [renda, setRenda] = React.useState('');
  const [diaRenda, setDiaRenda] = React.useState('5');
  const [rendaVaria, setRendaVaria] = React.useState(false);
  const [contas, setContas] = React.useState<LinhaConta[]>(() =>
    CONTAS_COMUNS.map((conta) => ({ chave: novaChave(), nome: conta.nome, categoria: conta.categoria, marcada: false, valor: '', dia: String(conta.dia), livre: false }))
  );
  const [destino, setDestino] = React.useState<Destino>('whatsapp');
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const feitos = React.useRef({ carteiras: false, renda: false, contas: false });

  const carteirasExistentes = shell?.wallets ?? [];
  // Toda conta nasce com uma "Carteira Principal" zerada: só conta como "já tem carteiras" se alguma tiver saldo.
  const soCarteiraPadrao = carteirasExistentes.every((c) => Number(c.balance || 0) === 0);

  React.useEffect(() => {
    if (!onboardingPendente || nomeConta) return;
    const atual = workspaces.find((item) => item.id === workspaceAtivoId);
    setNomeConta(atual?.name || 'Minha conta');
  }, [nomeConta, onboardingPendente, workspaceAtivoId, workspaces]);

  const mudarCarteira = (chave: string, parcial: Partial<LinhaCarteira>) =>
    setCarteiras((atual) => atual.map((item) => (item.chave === chave ? { ...item, ...parcial } : item)));
  const mudarConta = (chave: string, parcial: Partial<LinhaConta>) =>
    setContas((atual) => atual.map((item) => (item.chave === chave ? { ...item, ...parcial } : item)));

  const carteiraDaRenda = () => {
    if (soCarteiraPadrao) {
      const criada = carteiras.find((c) => c.tipo === 'BANK' && c.nome.trim()) || carteiras.find((c) => c.tipo !== 'CREDIT_CARD' && c.nome.trim());
      if (criada) return criada.nome.trim();
    }
    const existente = carteirasExistentes.find((c) => tipoCarteiraPeloNome(c.name) === 'BANK') || carteirasExistentes[0];
    return existente?.name || 'Conta do banco';
  };

  const dispensar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const resposta = await fetch('/api/onboarding', { method: 'PATCH', headers: await obterCabecalhos(true), body: JSON.stringify({ dismissed: true }) });
      if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível salvar'));
      fecharOnboarding();
      if (feitos.current.carteiras || feitos.current.renda || feitos.current.contas) await recarregarShell();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar agora.');
    } finally {
      setSalvando(false);
    }
  };

  const salvarCarteiras = async () => {
    if (feitos.current.carteiras || !soCarteiraPadrao) return;
    const validas = carteiras.filter((c) => c.nome.trim());
    const padrao = carteirasExistentes.filter((c) => c.name === 'Carteira Principal');
    const outrasExistentes = new Set(carteirasExistentes.filter((c) => c.name !== 'Carteira Principal').map((c) => c.name.trim().toLowerCase()));
    const nomes = new Set<string>();
    for (const c of validas) {
      const chave = c.nome.trim().toLowerCase();
      if (nomes.has(chave)) throw new Error(`Há duas carteiras chamadas "${c.nome.trim()}". Use nomes diferentes.`);
      if (outrasExistentes.has(chave)) throw new Error(`Você já tem uma carteira chamada "${c.nome.trim()}". Use outro nome.`);
      nomes.add(chave);
    }
    for (const c of validas) {
      const valor = lerValor(c.saldo) ?? 0;
      const saldo = c.tipo === 'CREDIT_CARD' ? -Math.abs(valor) : valor;
      const resposta = await fetch('/api/wallets', {
        method: 'POST',
        headers: await obterCabecalhos(true),
        body: JSON.stringify({ bank: '', name: c.nome.trim(), type: c.tipo, initialBalance: String(saldo) }),
      });
      if (!resposta.ok) throw new Error(await lerErro(resposta, `Não foi possível criar a carteira ${c.nome.trim()}`));
    }
    // A carteira padrão vazia sai, para não ficar uma "Carteira Principal" a mais (se tiver lançamento, a API recusa e ela fica).
    if (validas.length > 0 && !nomes.has('carteira principal')) {
      for (const c of padrao) {
        await fetch(`/api/wallets?id=${encodeURIComponent(c.id)}`, { method: 'DELETE', headers: await obterCabecalhos(false) }).catch(() => null);
      }
    }
    feitos.current.carteiras = true;
  };

  const salvarRenda = async () => {
    if (feitos.current.renda || rendaVaria) return;
    const valor = lerValor(renda);
    if (!valor || valor <= 0) return;
    const dia = Math.min(31, Math.max(1, Number(diaRenda) || 5));
    const resposta = await fetch('/api/recurrence-rules', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        kind: 'INCOME',
        title: 'Salário',
        description: null,
        amount: valor,
        wallet: carteiraDaRenda(),
        category: 'Salário',
        paymentMethod: 'BANK_TRANSFER',
        frequency: 'MONTHLY',
        interval: 1,
        startDate: proximaData(dia),
        endDate: null,
        status: 'ACTIVE',
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível salvar a renda'));
    feitos.current.renda = true;
  };

  const salvarContas = async () => {
    if (feitos.current.contas) return;
    const marcadas = contas.filter((c) => c.marcada && c.nome.trim() && (lerValor(c.valor) ?? 0) > 0);
    for (const c of marcadas) {
      const dia = Math.min(31, Math.max(1, Number(c.dia) || 10));
      const resposta = await fetch('/api/recurring-debts', {
        method: 'POST',
        headers: await obterCabecalhos(true),
        body: JSON.stringify({
          creditor: c.nome.trim(),
          amount: lerValor(c.valor),
          category: c.categoria,
          frequency: 'MONTHLY',
          interval: 1,
          startDate: proximaData(dia),
          endDate: null,
          dueDay: dia,
          notes: null,
        }),
      });
      if (!resposta.ok) throw new Error(await lerErro(resposta, `Não foi possível salvar ${c.nome.trim()}`));
    }
    feitos.current.contas = true;
  };

  const concluir = async () => {
    const resposta = await fetch('/api/onboarding', {
      method: 'POST',
      headers: await obterCabecalhos(true),
      body: JSON.stringify({
        workspaceName: nomeConta.trim() || 'Minha conta',
        objective: objetivo,
        financialProfile: null,
        desiredPlan: 'FREE',
        aiSuggestionsEnabled: true,
      }),
    });
    if (!resposta.ok) throw new Error(await lerErro(resposta, 'Não foi possível concluir'));
    fecharOnboarding();
    await recarregarShell();
    router.push(destino === 'whatsapp' ? '/app/whatsapp' : destino === 'extrato' ? '/app/carteiras?importar=1' : '/app/lancamentos?novo=1');
  };

  const avancar = async () => {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      if (passo === 1) await salvarCarteiras();
      if (passo === 2) await salvarRenda();
      if (passo === 3) await salvarContas();
      if (passo === TOTAL_PASSOS - 1) {
        await concluir();
        return;
      }
      setPasso((atual) => atual + 1);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar agora.');
    } finally {
      setSalvando(false);
    }
  };

  const titulos = [
    'Boas-vindas ao Cote Finance AI',
    'Onde está o seu dinheiro hoje?',
    'Quanto entra por mês?',
    'Quais contas chegam todo mês?',
    'Como você quer registrar os gastos?',
  ];
  const descricoes = [
    'Em 5 passos rápidos o app já mostra quanto você pode gastar por dia até o fim do mês.',
    'O saldo de cada conta é o ponto de partida. Olhe no app do banco e digite o valor de hoje.',
    'Com a renda e o dia do pagamento, o app prevê como o mês termina.',
    'Marque as que você paga e digite o valor e o dia. O app avisa antes de cada vencimento.',
    'Dá para usar os três. Escolha por onde começar.',
  ];

  const contasMarcadas = contas.filter((c) => c.marcada && (lerValor(c.valor) ?? 0) > 0);
  const totalContas = contasMarcadas.reduce((s, c) => s + (lerValor(c.valor) ?? 0), 0);
  const valorRenda = lerValor(renda);

  return (
    <Modal
      aberto={onboardingPendente}
      aoFechar={() => void dispensar()}
      titulo={titulos[passo]}
      descricao={descricoes[passo]}
      largura="lg"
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
          <Botao onClick={() => void avancar()} carregando={salvando}>
            {passo === TOTAL_PASSOS - 1 ? 'Concluir e começar' : passo >= 1 ? 'Salvar e continuar' : 'Continuar'}
          </Botao>
        </>
      }
    >
      <Progresso passo={passo} />
      <div className="space-y-5">
        {passo === 0 ? (
          <>
            <Campo rotulo="Nome desta conta financeira" ajuda="Por exemplo: Casa, Família Silva ou Meu negócio.">
              <Entrada value={nomeConta} onChange={(evento) => setNomeConta(evento.target.value)} maxLength={60} />
            </Campo>
            <fieldset className="space-y-2">
              <legend className="cj-campo-rotulo mb-2">Qual é o seu principal objetivo?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {OBJETIVOS_CONTA.map((item) => (
                  <OpcaoCartao key={item} titulo={item} selecionada={objetivo === item} aoEscolher={() => setObjetivo(item)} />
                ))}
              </div>
            </fieldset>
          </>
        ) : null}

        {passo === 1 ? (
          !soCarteiraPadrao ? (
            <div className="space-y-3">
              <p className="text-[0.95rem] text-[var(--text-secondary)]">
                Você já tem estas carteiras. Se algum saldo estiver diferente do banco, ajuste depois em Carteiras.
              </p>
              <ul className="divide-y divide-[var(--border-default)] rounded-[var(--radius-md)] border border-[var(--border-default)]">
                {carteirasExistentes.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="font-semibold">{c.name}</span>
                    <span className="num font-bold">{formatarMoeda(Number(c.balance || 0))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="space-y-3">
              {carteiras.map((c, indice) => (
                <div
                  key={c.chave}
                  className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-default)] p-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-end"
                >
                  <Campo rotulo={c.tipo === 'CREDIT_CARD' ? 'Nome do cartão' : c.tipo === 'INVESTMENT' ? 'Nome da reserva' : 'Nome da conta'}>
                    <Entrada value={c.nome} maxLength={60} onChange={(evento) => mudarCarteira(c.chave, { nome: evento.target.value })} />
                  </Campo>
                  <Campo rotulo={c.tipo === 'CREDIT_CARD' ? 'Fatura aberta hoje' : c.tipo === 'INVESTMENT' ? 'Valor guardado' : 'Saldo de hoje'}>
                    <EntradaValor valor={c.saldo} aoMudar={(texto) => mudarCarteira(c.chave, { saldo: texto })} />
                  </Campo>
                  {indice > 0 ? (
                    <button
                      type="button"
                      onClick={() => setCarteiras((atual) => atual.filter((item) => item.chave !== c.chave))}
                      className="flex size-11 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                      aria-label={`Remover ${c.nome || 'esta carteira'}`}
                    >
                      <Trash2 size={18} />
                    </button>
                  ) : (
                    <span className="hidden sm:block sm:w-11" />
                  )}
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['Cartão de crédito', 'CREDIT_CARD'],
                    ['Dinheiro', 'CASH'],
                    ['Reserva', 'INVESTMENT'],
                    ['Outra conta', 'BANK'],
                  ] as Array<[string, TipoCarteira]>
                ).map(([nome, tipo]) => (
                  <BotaoAdicionar
                    key={nome}
                    onClick={() => setCarteiras((atual) => [...atual, { chave: novaChave(), nome: nome === 'Outra conta' ? '' : nome, tipo, saldo: '' }])}
                  >
                    {nome}
                  </BotaoAdicionar>
                ))}
              </div>
              <p className="text-[0.85rem] text-[var(--text-muted)]">
                Cartão e reserva ficam fora do dinheiro disponível para gastar. O app nunca pede a senha do banco.
              </p>
            </div>
          )
        ) : null}

        {passo === 2 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <Campo rotulo="Salário ou renda do mês (líquido)" ajuda="O que cai na conta, depois dos descontos.">
                <EntradaValor valor={renda} aoMudar={setRenda} destaque disabled={rendaVaria} />
              </Campo>
              <Campo rotulo="Dia em que cai">
                <Selecao value={diaRenda} onChange={(evento) => setDiaRenda(evento.target.value)} disabled={rendaVaria}>
                  {DIAS.map((dia) => (
                    <option key={dia} value={dia}>
                      Dia {dia}
                    </option>
                  ))}
                </Selecao>
              </Campo>
            </div>
            <label className="flex min-h-11 items-center gap-3 text-[0.95rem]">
              <input type="checkbox" checked={rendaVaria} onChange={(evento) => setRendaVaria(evento.target.checked)} className="size-5 accent-[var(--primary)]" />
              Minha renda muda todo mês (autônomo, comissão, vendas). Vou lançar cada entrada.
            </label>
            {!rendaVaria && valorRenda ? (
              <p className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] px-4 py-3 text-[0.92rem] text-[var(--text-secondary)]">
                Todo dia {diaRenda}, {formatarMoeda(valorRenda)} entram em {carteiraDaRenda()}. Dá para mudar depois em Lançamentos.
              </p>
            ) : null}
          </div>
        ) : null}

        {passo === 3 ? (
          <div className="space-y-2">
            <ul className="space-y-2">
              {contas.map((c) => (
                <li
                  key={c.chave}
                  className={cn(
                    'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-[var(--radius-md)] border px-3 py-2 sm:grid-cols-[auto_minmax(0,1fr)_150px_110px]',
                    c.marcada ? 'border-[var(--primary)] bg-[var(--bg-hover)]' : 'border-[var(--border-default)]'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={c.marcada}
                    onChange={(evento) => mudarConta(c.chave, { marcada: evento.target.checked })}
                    className="size-5 accent-[var(--primary)]"
                    aria-label={`Pago ${c.nome || 'esta conta'} todo mês`}
                  />
                  {c.livre ? (
                    <Entrada
                      value={c.nome}
                      placeholder="Nome da conta"
                      maxLength={60}
                      aria-label="Nome da conta"
                      onChange={(evento) => mudarConta(c.chave, { nome: evento.target.value })}
                    />
                  ) : (
                    <span className="font-semibold">{c.nome}</span>
                  )}
                  {c.marcada ? (
                    <>
                      <div className="col-span-2 sm:col-span-1">
                        <EntradaValor valor={c.valor} aria-label={`Valor de ${c.nome || 'a conta'}`} aoMudar={(texto) => mudarConta(c.chave, { valor: texto })} />
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <Selecao value={c.dia} aria-label={`Dia do vencimento de ${c.nome || 'a conta'}`} onChange={(evento) => mudarConta(c.chave, { dia: evento.target.value })}>
                          {DIAS.map((dia) => (
                            <option key={dia} value={dia}>
                              Dia {dia}
                            </option>
                          ))}
                        </Selecao>
                      </div>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
            <BotaoAdicionar
              onClick={() => setContas((atual) => [...atual, { chave: novaChave(), nome: '', categoria: 'Outros', marcada: true, valor: '', dia: '10', livre: true }])}
            >
              Outra conta
            </BotaoAdicionar>
            {contasMarcadas.length > 0 ? (
              <p className="text-[0.92rem] text-[var(--text-secondary)]">
                {contasMarcadas.length} {contasMarcadas.length === 1 ? 'conta' : 'contas'} somando <strong className="num">{formatarMoeda(totalContas)}</strong> por mês.
              </p>
            ) : (
              <p className="text-[0.88rem] text-[var(--text-muted)]">Pode pular e cadastrar depois em Dívidas, na aba Contas fixas.</p>
            )}
          </div>
        ) : null}

        {passo === 4 ? (
          <div className="space-y-2">
            <OpcaoCartao
              icone={<MessageCircle size={20} />}
              titulo="Pelo WhatsApp"
              texto='Mande "gastei 42 no mercado" ou um áudio e o lançamento entra sozinho.'
              selecionada={destino === 'whatsapp'}
              aoEscolher={() => setDestino('whatsapp')}
            />
            <OpcaoCartao
              icone={<FileUp size={20} />}
              titulo="Importando o extrato do banco"
              texto="Baixe o arquivo OFX ou CSV no app do banco e o mês se monta com os valores reais."
              selecionada={destino === 'extrato'}
              aoEscolher={() => setDestino('extrato')}
            />
            <OpcaoCartao
              icone={<PenLine size={20} />}
              titulo="Anotando no app"
              texto="Pelo botão Novo lançamento, com sugestão de categoria e leitura de comprovante."
              selecionada={destino === 'manual'}
              aoEscolher={() => setDestino('manual')}
            />
          </div>
        ) : null}

        {erro ? <Aviso tom="erro">{erro}</Aviso> : null}
      </div>
    </Modal>
  );
}
