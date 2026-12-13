'use client';

import * as React from 'react';
import { CheckCircle2, FileUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Aviso } from '@/components/ui/aviso';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Campo, Selecao } from '@/components/ui/campo';
import { Modal } from '@/components/ui/modal';
import { EntradaValor, lerValor as lerValorDigitado } from '@/components/telas/campo-valor';
import { formatarData, formatarMoeda } from '@/components/telas/formatos';
import { lerArquivoTexto, lerExtrato, type LinhaExtrato, type ResultadoExtrato } from '@/lib/importar-extrato';

/* Importar extrato: o arquivo OFX ou CSV do banco é lido aqui no navegador, a pessoa confere as linhas e escolhe o
   saldo final; só então as linhas vão para o servidor (POST /api/importar/extrato), que não grava nada repetido. */

export type DadosImportacao = {
  walletId: string;
  linhas: LinhaExtrato[];
  cartao: boolean;
  /** Saldo que a carteira deve ficar; null = só somar as linhas ao saldo do app. */
  saldoHoje: number | null;
};

export type ResultadoImportacaoTela = {
  importados: number;
  jaImportados: number;
  iguaisAoManual: number;
  ajuste: number;
  saldoFinal: number;
  categorias: Record<string, number>;
};

type CarteiraSimples = { id: string; nome: string; saldo: number };
type Etapa = 'arquivo' | 'conferir' | 'pronto';
type ModoSaldo = 'extrato' | 'manter' | 'somar' | 'informar';

export function ImportarExtrato({
  aberto,
  aoFechar,
  carteiras,
  carteiraInicial,
  aoImportar,
  hrefLancamentos,
}: {
  aberto: boolean;
  aoFechar: () => void;
  carteiras: CarteiraSimples[];
  carteiraInicial?: string | null;
  aoImportar: (dados: DadosImportacao) => Promise<ResultadoImportacaoTela>;
  hrefLancamentos?: string;
}) {
  const [etapa, setEtapa] = React.useState<Etapa>('arquivo');
  const [walletId, setWalletId] = React.useState('');
  const [cartao, setCartao] = React.useState(false);
  const [nomeArquivo, setNomeArquivo] = React.useState('');
  const [textoArquivo, setTextoArquivo] = React.useState('');
  const [leitura, setLeitura] = React.useState<ResultadoExtrato | null>(null);
  const [marcadas, setMarcadas] = React.useState<Set<string>>(new Set());
  const [modoSaldo, setModoSaldo] = React.useState<ModoSaldo>('somar');
  const [saldoDigitado, setSaldoDigitado] = React.useState('');
  const [saldoNegativo, setSaldoNegativo] = React.useState(false);
  const [enviando, setEnviando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [resultado, setResultado] = React.useState<ResultadoImportacaoTela | null>(null);
  const entradaArquivo = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!aberto) return;
    setEtapa('arquivo');
    setWalletId(carteiraInicial && carteiras.some((c) => c.id === carteiraInicial) ? carteiraInicial : carteiras[0]?.id || '');
    setCartao(false);
    setNomeArquivo('');
    setTextoArquivo('');
    setLeitura(null);
    setMarcadas(new Set());
    setSaldoDigitado('');
    setSaldoNegativo(false);
    setErro(null);
    setResultado(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto]);

  const carteira = carteiras.find((c) => c.id === walletId) || null;

  const ler = React.useCallback(
    (texto: string, nome: string, comoCartao: boolean) => {
      const lido = lerExtrato(nome, texto, { cartao: comoCartao });
      setLeitura(lido);
      setMarcadas(new Set(lido.linhas.map((l) => l.id)));
      setModoSaldo(typeof lido.saldoFinal === 'number' ? 'extrato' : carteira && carteira.saldo !== 0 ? 'manter' : 'somar');
      return lido;
    },
    [carteira]
  );

  const escolherArquivo = async (arquivo: File | null) => {
    setErro(null);
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) {
      setErro('O arquivo passa de 5 MB. Exporte um período menor.');
      return;
    }
    try {
      const texto = await lerArquivoTexto(arquivo);
      setNomeArquivo(arquivo.name);
      setTextoArquivo(texto);
      const lido = ler(texto, arquivo.name, cartao);
      if (lido.linhas.length === 0) {
        setErro(lido.avisos[0] || 'Não encontramos lançamentos neste arquivo.');
        return;
      }
      setEtapa('conferir');
    } catch {
      setErro('Não foi possível ler o arquivo. Confira se é um OFX ou CSV exportado pelo banco.');
    }
  };

  const linhas = leitura?.linhas ?? [];
  const escolhidas = linhas.filter((l) => marcadas.has(l.id));
  const entradas = escolhidas.filter((l) => l.valor > 0).reduce((s, l) => s + l.valor, 0);
  const saidas = escolhidas.filter((l) => l.valor < 0).reduce((s, l) => s + Math.abs(l.valor), 0);
  const datas = linhas.map((l) => l.data).sort();
  const somaEscolhidas = Math.round((entradas - saidas) * 100) / 100;

  const saldoEscolhido = (): number | null => {
    if (modoSaldo === 'extrato' && typeof leitura?.saldoFinal === 'number') return leitura.saldoFinal;
    if (modoSaldo === 'manter' && carteira) return carteira.saldo;
    if (modoSaldo === 'informar') {
      const valor = lerValorDigitado(saldoDigitado);
      return valor === null ? null : saldoNegativo ? -Math.abs(valor) : Math.abs(valor);
    }
    return null;
  };

  const importar = async () => {
    setErro(null);
    if (!carteira) {
      setErro('Escolha a carteira do extrato.');
      return;
    }
    if (escolhidas.length === 0) {
      setErro('Marque pelo menos uma linha.');
      return;
    }
    const saldoHoje = saldoEscolhido();
    if (modoSaldo === 'informar' && saldoHoje === null) {
      setErro('Digite o saldo de hoje nessa conta.');
      return;
    }
    setEnviando(true);
    try {
      const resposta = await aoImportar({ walletId: carteira.id, linhas: escolhidas, cartao, saldoHoje });
      setResultado(resposta);
      setEtapa('pronto');
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível importar o extrato.');
    } finally {
      setEnviando(false);
    }
  };

  const alternar = (id: string) =>
    setMarcadas((atual) => {
      const nova = new Set(atual);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });

  const rodape =
    etapa === 'arquivo' ? (
      <Botao variante="fantasma" onClick={aoFechar}>
        Cancelar
      </Botao>
    ) : etapa === 'conferir' ? (
      <>
        <Botao variante="fantasma" onClick={() => setEtapa('arquivo')} disabled={enviando}>
          Voltar
        </Botao>
        <Botao onClick={() => void importar()} disabled={enviando || escolhidas.length === 0}>
          {enviando ? 'Importando...' : `Importar ${escolhidas.length} ${escolhidas.length === 1 ? 'lançamento' : 'lançamentos'}`}
        </Botao>
      </>
    ) : (
      <>
        {hrefLancamentos ? (
          <BotaoLink href={hrefLancamentos} variante="fantasma">
            Ver lançamentos
          </BotaoLink>
        ) : null}
        <Botao onClick={aoFechar}>Concluir</Botao>
      </>
    );

  return (
    <Modal
      aberto={aberto}
      aoFechar={enviando ? () => undefined : aoFechar}
      titulo={etapa === 'pronto' ? 'Extrato importado' : 'Importar extrato do banco'}
      descricao={
        etapa === 'arquivo'
          ? 'Use o arquivo OFX ou CSV que o app ou o site do seu banco exporta. O arquivo é lido aqui no seu aparelho, e você confere tudo antes de importar.'
          : etapa === 'conferir'
            ? `${nomeArquivo}${leitura?.banco ? ` · banco ${leitura.banco}` : ''}`
            : undefined
      }
      largura="lg"
      rodape={rodape}
    >
      {erro ? (
        <Aviso tom="erro" className="mb-4">
          {erro}
        </Aviso>
      ) : null}

      {etapa === 'arquivo' ? (
        <div className="space-y-5">
          {carteiras.length === 0 ? (
            <Aviso tom="atencao">Cadastre primeiro a carteira (a conta do banco ou o cartão) para onde o extrato vai.</Aviso>
          ) : (
            <Campo rotulo="Carteira do extrato" ajuda="A conta do banco ou o cartão de onde saiu o arquivo.">
              <Selecao value={walletId} onChange={(evento) => setWalletId(evento.target.value)}>
                {carteiras.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} ({formatarMoeda(c.saldo)})
                  </option>
                ))}
              </Selecao>
            </Campo>
          )}

          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              checked={cartao}
              onChange={(evento) => {
                setCartao(evento.target.checked);
                if (textoArquivo) ler(textoArquivo, nomeArquivo, evento.target.checked);
              }}
              className="mt-0.5 size-5 accent-[var(--primary)]"
            />
            <span>
              <span className="font-semibold">É a fatura do cartão de crédito (CSV)</span>
              <span className="block text-[0.88rem] text-[var(--text-secondary)]">Na fatura os gastos vêm positivos; marcando, eles entram como saídas.</span>
            </span>
          </label>

          <button
            type="button"
            disabled={carteiras.length === 0}
            onClick={() => entradaArquivo.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-tertiary)] px-6 py-9 text-center transition hover:border-[var(--primary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
            onDragOver={(evento) => evento.preventDefault()}
            onDrop={(evento) => {
              evento.preventDefault();
              void escolherArquivo(evento.dataTransfer.files?.[0] ?? null);
            }}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary-strong)]" aria-hidden="true">
              <FileUp size={22} />
            </span>
            <span className="font-bold">Escolher o arquivo do extrato</span>
            <span className="text-[0.88rem] text-[var(--text-secondary)]">OFX ou CSV, até 5 MB. Também dá para arrastar o arquivo até aqui.</span>
          </button>
          <input
            ref={entradaArquivo}
            type="file"
            accept=".ofx,.csv,.txt,application/x-ofx,text/csv"
            className="sr-only"
            onChange={(evento) => {
              void escolherArquivo(evento.target.files?.[0] ?? null);
              evento.target.value = '';
            }}
          />

          <details className="rounded-[var(--radius-md)] border border-[var(--border-default)] px-4 py-3 text-[0.9rem]">
            <summary className="cursor-pointer font-semibold">Onde acho esse arquivo no meu banco?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-[var(--text-secondary)]">
              <li>No site ou app do banco, abra o extrato da conta e procure por Exportar, Baixar ou Salvar.</li>
              <li>Escolha o formato OFX (também chamado de Money) quando aparecer. Ele traz o saldo e não repete lançamentos.</li>
              <li>Se só tiver CSV ou Excel, salve como CSV. Na fatura do cartão, marque a opção de fatura acima.</li>
            </ul>
          </details>
        </div>
      ) : null}

      {etapa === 'conferir' && leitura ? (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-3">
              <dt className="text-[0.8rem] text-[var(--text-muted)]">Período</dt>
              <dd className="font-bold">
                {datas.length ? `${formatarData(datas[0], 'diaMes')} a ${formatarData(datas[datas.length - 1], 'diaMes')}` : '—'}
              </dd>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-3">
              <dt className="text-[0.8rem] text-[var(--text-muted)]">Marcadas</dt>
              <dd className="font-bold">
                {escolhidas.length} de {linhas.length}
              </dd>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-3">
              <dt className="text-[0.8rem] text-[var(--text-muted)]">Entradas</dt>
              <dd className="num font-bold text-[var(--success)]">+ {formatarMoeda(entradas)}</dd>
            </div>
            <div className="rounded-[var(--radius-md)] bg-[var(--bg-tertiary)] p-3">
              <dt className="text-[0.8rem] text-[var(--text-muted)]">Saídas</dt>
              <dd className="num font-bold">− {formatarMoeda(saidas)}</dd>
            </div>
          </dl>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="font-semibold">Lançamentos do arquivo</p>
              <button
                type="button"
                className="min-h-11 rounded-full px-3 text-[0.9rem] font-semibold text-[var(--primary-strong)] hover:bg-[var(--bg-hover)]"
                onClick={() => setMarcadas(escolhidas.length === linhas.length ? new Set() : new Set(linhas.map((l) => l.id)))}
              >
                {escolhidas.length === linhas.length ? 'Desmarcar todas' : 'Marcar todas'}
              </button>
            </div>
            <ul className="max-h-[300px] divide-y divide-[var(--border-default)] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-default)]">
              {linhas.map((l) => (
                <li key={l.id}>
                  <label className={cn('flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2', !marcadas.has(l.id) && 'opacity-55')}>
                    <input type="checkbox" checked={marcadas.has(l.id)} onChange={() => alternar(l.id)} className="size-5 shrink-0 accent-[var(--primary)]" />
                    <span className="w-[78px] shrink-0 whitespace-nowrap text-[0.85rem] font-semibold text-[var(--text-muted)]">{formatarData(l.data, 'diaMes')}</span>
                    <span className="min-w-0 flex-1 truncate text-[0.92rem]">{l.descricao}</span>
                    <span className={cn('num shrink-0 font-bold tabular-nums', l.valor > 0 ? 'text-[var(--success)]' : 'text-[var(--text-primary)]')}>
                      {l.valor > 0 ? '+ ' : '− '}
                      {formatarMoeda(Math.abs(l.valor))}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[0.85rem] text-[var(--text-muted)]">
              Linhas que já foram importadas antes, ou que você já anotou à mão (mesmo dia e valor), não entram de novo.
            </p>
          </div>

          {carteira ? (
            <fieldset className="space-y-2">
              <legend className="mb-1 font-semibold">Saldo de {carteira.nome} depois de importar</legend>
              {typeof leitura.saldoFinal === 'number' ? (
                <OpcaoSaldo nome="saldo" valor="extrato" atual={modoSaldo} aoMudar={setModoSaldo}>
                  Usar o saldo do extrato: <strong className="num">{formatarMoeda(leitura.saldoFinal)}</strong>
                  <span className="block text-[0.85rem] text-[var(--text-secondary)]">O mais certo: é o saldo que o banco informou no arquivo.</span>
                </OpcaoSaldo>
              ) : null}
              <OpcaoSaldo nome="saldo" valor="manter" atual={modoSaldo} aoMudar={setModoSaldo}>
                Manter o saldo que está no app: <strong className="num">{formatarMoeda(carteira.saldo)}</strong>
                <span className="block text-[0.85rem] text-[var(--text-secondary)]">Escolha se você já tinha informado o saldo de hoje.</span>
              </OpcaoSaldo>
              <OpcaoSaldo nome="saldo" valor="somar" atual={modoSaldo} aoMudar={setModoSaldo}>
                Somar os lançamentos ao saldo do app:{' '}
                <strong className="num">{formatarMoeda(Math.round((carteira.saldo + somaEscolhidas) * 100) / 100)}</strong>
              </OpcaoSaldo>
              <OpcaoSaldo nome="saldo" valor="informar" atual={modoSaldo} aoMudar={setModoSaldo}>
                Informar o saldo de hoje
              </OpcaoSaldo>
              {modoSaldo === 'informar' ? (
                <Campo rotulo="Saldo de hoje nessa conta" ajuda="O valor que aparece no app do banco agora. A diferença vira um ajuste de saldo." className="pl-8">
                  <EntradaValor valor={saldoDigitado} aoMudar={setSaldoDigitado} />
                  <label className="mt-2 flex min-h-11 items-center gap-3 text-[0.92rem]">
                    <input type="checkbox" checked={saldoNegativo} onChange={(evento) => setSaldoNegativo(evento.target.checked)} className="size-5 accent-[var(--primary)]" />
                    O saldo está negativo (cheque especial ou fatura)
                  </label>
                </Campo>
              ) : null}
            </fieldset>
          ) : null}
        </div>
      ) : null}

      {etapa === 'pronto' && resultado ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-[var(--radius-md)] bg-[color:var(--success-bg)] p-4">
            <CheckCircle2 className="mt-0.5 shrink-0 text-[var(--success)]" size={22} aria-hidden="true" />
            <div>
              <p className="font-bold">
                {resultado.importados === 0
                  ? 'Nada novo para importar'
                  : `${resultado.importados} ${resultado.importados === 1 ? 'lançamento importado' : 'lançamentos importados'}`}
              </p>
              <p className="text-[0.92rem] text-[var(--text-secondary)]">
                Saldo de {carteira?.nome || 'a carteira'}: <strong className="num">{formatarMoeda(resultado.saldoFinal)}</strong>
                {Math.abs(resultado.ajuste) >= 0.01 ? ` (com um ajuste de saldo de ${formatarMoeda(resultado.ajuste)})` : ''}.
              </p>
            </div>
          </div>
          <ul className="space-y-1 text-[0.92rem] text-[var(--text-secondary)]">
            {resultado.jaImportados > 0 ? <li>{resultado.jaImportados} já tinham sido importados antes e ficaram de fora.</li> : null}
            {resultado.iguaisAoManual > 0 ? <li>{resultado.iguaisAoManual} eram iguais a lançamentos que você já tinha anotado e ficaram de fora.</li> : null}
            {Object.keys(resultado.categorias).length > 0 ? (
              <li>
                Categorias:{' '}
                {Object.entries(resultado.categorias)
                  .sort((a, b) => b[1] - a[1])
                  .map(([nome, n]) => `${nome} (${n})`)
                  .join(', ')}
                . Dá para trocar a categoria de qualquer um em Lançamentos.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </Modal>
  );
}

function OpcaoSaldo({
  nome,
  valor,
  atual,
  aoMudar,
  children,
}: {
  nome: string;
  valor: ModoSaldo;
  atual: ModoSaldo;
  aoMudar: (valor: ModoSaldo) => void;
  children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 transition',
        atual === valor ? 'border-[var(--primary)] bg-[var(--bg-hover)]' : 'border-[var(--border-default)]'
      )}
    >
      <input type="radio" name={nome} checked={atual === valor} onChange={() => aoMudar(valor)} className="mt-1 size-4 shrink-0 accent-[var(--primary)]" />
      <span className="text-[0.95rem]">{children}</span>
    </label>
  );
}
