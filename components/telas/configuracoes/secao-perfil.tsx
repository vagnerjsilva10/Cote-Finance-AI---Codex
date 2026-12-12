'use client';

import * as React from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Aviso } from '@/components/ui/aviso';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho } from '@/components/ui/cartao';
import { Campo, Entrada } from '@/components/ui/campo';
import { emailValido, prepararFoto, type PerfilConfig } from './regras';

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'C';
  return (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
}

export function FotoPerfil({ nome, url, tamanho = 80 }: { nome: string; url: string | null; tamanho?: number }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        width={tamanho}
        height={tamanho}
        className="shrink-0 rounded-full border border-[var(--border-default)] object-cover"
        style={{ width: tamanho, height: tamanho }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full bg-[color:var(--primary-soft)] text-[1.6rem] font-bold text-[var(--primary-strong)]"
      style={{ width: tamanho, height: tamanho }}
    >
      {iniciais(nome)}
    </span>
  );
}

/** Perfil: foto, nome e e-mail do login. */
export function SecaoPerfil({
  perfil,
  aoSalvar,
}: {
  perfil: PerfilConfig;
  /** Devolve um aviso opcional (ex.: confirmação do e-mail novo). */
  aoSalvar: (dados: PerfilConfig) => Promise<string | null>;
}) {
  const [nome, setNome] = React.useState(perfil.nome);
  const [email, setEmail] = React.useState(perfil.email);
  const [foto, setFoto] = React.useState<string | null>(perfil.avatarUrl);
  const [preparandoFoto, setPreparandoFoto] = React.useState(false);
  const [salvando, setSalvando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [erroEmail, setErroEmail] = React.useState<string | null>(null);
  const [resultado, setResultado] = React.useState<{ texto: string; nota: string | null } | null>(null);
  const arquivoRef = React.useRef<HTMLInputElement>(null);

  // Quando o perfil muda por fora (outra aba, login novo), o formulário acompanha.
  React.useEffect(() => {
    setNome(perfil.nome);
    setEmail(perfil.email);
    setFoto(perfil.avatarUrl);
  }, [perfil.avatarUrl, perfil.email, perfil.nome]);

  const alterado = nome.trim() !== perfil.nome.trim() || email.trim() !== perfil.email.trim() || (foto || null) !== (perfil.avatarUrl || null);

  const escolherFoto = async (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!arquivo) return;
    setErro(null);
    setResultado(null);
    setPreparandoFoto(true);
    try {
      setFoto(await prepararFoto(arquivo));
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível usar essa imagem.');
    } finally {
      setPreparandoFoto(false);
    }
  };

  const salvar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    setErro(null);
    setResultado(null);
    if (email.trim() && !emailValido(email)) {
      setErroEmail('Confira o e-mail. Ele precisa ter o formato nome@exemplo.com.');
      return;
    }
    setErroEmail(null);
    setSalvando(true);
    try {
      const nota = await aoSalvar({ nome: nome.trim(), email: email.trim() || perfil.email, avatarUrl: foto });
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
      setResultado({ texto: `Perfil salvo às ${hora}.`, nota });
    } catch (falha) {
      setErro(falha instanceof Error && falha.message ? falha.message : 'Não foi possível salvar o perfil.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Cartao como="section" aria-labelledby="titulo-perfil">
      <CartaoCabecalho id="titulo-perfil" titulo="Perfil" descricao="Seu nome, foto e e-mail de acesso." />
      <form onSubmit={salvar} className="mt-5 space-y-5" noValidate>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <FotoPerfil nome={nome || perfil.nome} url={foto} />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <input
                ref={arquivoRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={escolherFoto}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              />
              <Botao variante="fantasma" tamanho="sm" icone={ImagePlus} carregando={preparandoFoto} onClick={() => arquivoRef.current?.click()}>
                {foto ? 'Trocar foto' : 'Enviar foto'}
              </Botao>
              {foto ? (
                <Botao variante="texto" tamanho="sm" icone={Trash2} onClick={() => setFoto(null)} disabled={preparandoFoto}>
                  Remover foto
                </Botao>
              ) : null}
            </div>
            <p className="text-[0.85rem] text-[var(--text-secondary)]">PNG, JPG ou WEBP de até 5 MB. Sem foto, aparecem as suas iniciais.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Campo rotulo="Nome">
            <Entrada value={nome} onChange={(evento) => setNome(evento.target.value)} autoComplete="name" maxLength={120} />
          </Campo>
          <Campo
            rotulo="E-mail"
            erro={erroEmail}
            ajuda={erroEmail ? undefined : 'Se trocar, a mudança só vale depois que você confirmar pelo link enviado por e-mail.'}
          >
            <Entrada
              type="email"
              value={email}
              onChange={(evento) => {
                setEmail(evento.target.value);
                setErroEmail(null);
              }}
              autoComplete="email"
              inputMode="email"
            />
          </Campo>
        </div>

        {erro ? (
          <Aviso tom="erro" titulo="Não deu para salvar">
            {erro}
          </Aviso>
        ) : null}
        {resultado ? (
          <Aviso tom="sucesso" titulo={resultado.texto}>
            {resultado.nota}
          </Aviso>
        ) : null}

        <div className="flex justify-end">
          <Botao type="submit" carregando={salvando} disabled={!alterado || preparandoFoto}>
            Salvar perfil
          </Botao>
        </div>
      </form>
    </Cartao>
  );
}
