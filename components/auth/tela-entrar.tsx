'use client';

/* Tela de entrar e criar conta do app. A lógica (Supabase: senha, código por e-mail, Google e /api/setup-user) é a
   mesma do LoginView que ficava dentro de app/app/page.tsx; só o visual mudou para o padrão do site. */

import * as React from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import { LogoCoteFinance } from '@/components/brand/marca';
import { Botao } from '@/components/ui/botao';
import { Campo, Entrada } from '@/components/ui/campo';
import { Aviso } from '@/components/ui/aviso';
import { traduzErroAuth } from '@/lib/erros-auth';

const normalizePublicAppUrl = (value?: string | null) =>
  String(value || '')
    .trim()
    .replace(/\/+$/, '');

const getClientAppUrl = () => {
  const envUrl = normalizePublicAppUrl(process.env.NEXT_PUBLIC_APP_URL);
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined') {
    return normalizePublicAppUrl(window.location.origin);
  }
  return '';
};

const buildClientRedirectUrl = (path: string) => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseUrl = getClientAppUrl();
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
};

export type TelaEntrarProps = {
  onLoginSuccess: (user: any) => void;
  initialMode?: 'login' | 'signup';
};

export function TelaEntrar({ onLoginSuccess, initialMode = 'login' }: TelaEntrarProps) {
  const [loginMethod, setLoginMethod] = React.useState<'password' | 'otp'>('password');
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [otpCode, setOtpCode] = React.useState('');
  const [otpRequestedEmail, setOtpRequestedEmail] = React.useState('');
  const [acceptedTerms, setAcceptedTerms] = React.useState(false);
  const [isLogin, setIsLogin] = React.useState(initialMode !== 'signup');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [pendingConfirmationEmail, setPendingConfirmationEmail] = React.useState('');
  const AUTH_REQUEST_TIMEOUT_MS = 10000;
  const AUTH_RETRY_ATTEMPTS = 2;

  React.useEffect(() => {
    setIsLogin(initialMode !== 'signup');
    setLoginMethod('password');
    setOtpCode('');
    setOtpRequestedEmail('');
  }, [initialMode]);

  const passwordChecks = React.useMemo(
    () => [
      { label: 'Pelo menos 8 caracteres', valid: password.length >= 8 },
      { label: 'Pelo menos 1 letra', valid: /[A-Za-z]/.test(password) },
      { label: 'Pelo menos 1 número', valid: /\d/.test(password) },
    ],
    [password]
  );

  const validateSignup = () => {
    if (!firstName.trim()) return 'Informe seu nome.';
    if (!lastName.trim()) return 'Informe seu sobrenome.';
    if (!email.trim()) return 'Informe seu e-mail.';
    if (password.length < 8) return 'A senha deve ter no mínimo 8 caracteres.';
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return 'A senha deve conter letras e números.';
    }
    if (!acceptedTerms) return 'Você precisa aceitar os termos para continuar.';
    return null;
  };

  const authDebug = React.useCallback((event: string, payload?: Record<string, unknown>) => {
    if (process.env.NODE_ENV === 'production') return;
  console.debug('AUTH DEBUG:', {
      event,
      timestamp: new Date().toISOString(),
      ...(payload || {}),
    });
  }, []);

  const shouldRetryAuthError = React.useCallback((message: string) => {
    return /timeout|upstream request timeout|failed to fetch|network|fetch failed|temporarily unavailable/i.test(
      message
    );
  }, []);

  const runWithTimeout = React.useCallback(
    async <T,>(operation: Promise<T>, timeoutMessage: string): Promise<T> => {
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error(timeoutMessage));
        }, AUTH_REQUEST_TIMEOUT_MS);
      });

      try {
        return (await Promise.race([operation, timeoutPromise])) as T;
      } finally {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      }
    },
    [AUTH_REQUEST_TIMEOUT_MS]
  );

  const runWithRetry = React.useCallback(
    async <T,>(operationName: string, operationFactory: () => Promise<T>, timeoutMessage: string): Promise<T> => {
      let attempt = 0;
      let lastError: unknown = null;

      while (attempt < AUTH_RETRY_ATTEMPTS) {
        attempt += 1;
        try {
          authDebug(`${operationName}:start`, { attempt });
          const result = await runWithTimeout(operationFactory(), timeoutMessage);
          authDebug(`${operationName}:success`, { attempt });
          return result;
        } catch (error) {
          lastError = error;
          const message = error instanceof Error ? error.message : String(error || 'Erro desconhecido');
          const retryable = shouldRetryAuthError(message);
          authDebug(`${operationName}:error`, { attempt, retryable, message });

          if (!retryable || attempt >= AUTH_RETRY_ATTEMPTS) {
            break;
          }

          await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        }
      }

      throw lastError instanceof Error ? lastError : new Error(timeoutMessage);
    },
    [AUTH_RETRY_ATTEMPTS, authDebug, runWithTimeout, shouldRetryAuthError]
  );

  const runSetupForToken = async (accessToken: string) => {
    const setupRes = await runWithRetry(
      'setup_user',
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);
        return fetch('/api/setup-user', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          signal: controller.signal,
        }).finally(() => {
          clearTimeout(timeoutId);
        });
      },
      'Não foi possível finalizar sua sessão no servidor. Tente novamente.'
    );
    const setupData = await setupRes.json().catch(() => ({}));
    if (!setupRes.ok && setupData.error) throw new Error(setupData.error);
  };

  const handleResendConfirmation = async () => {
    if (!pendingConfirmationEmail || loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      authDebug('resend_confirmation:start', { email: pendingConfirmationEmail });
      const { error: resendError } = await runWithRetry(
        'resend_confirmation',
        () =>
          supabase.auth.resend({
            type: 'signup',
            email: pendingConfirmationEmail,
            options: {
              emailRedirectTo: buildClientRedirectUrl('/auth/confirm'),
            },
          }),
        'O reenvio do e-mail demorou demais. Verifique sua conexão e tente novamente.'
      );

      if (resendError) throw resendError;

      authDebug('resend_confirmation:done', { email: pendingConfirmationEmail });
      setNotice('Enviamos um novo e-mail de confirmação. Verifique sua caixa de entrada e spam.');
    } catch (err: any) {
      authDebug('resend_confirmation:failed', { message: String(err?.message || err || 'erro inesperado') });
      setError(err?.message || 'Não foi possível reenviar o e-mail de confirmação.');
    } finally {
      setLoading(false);
    }
  };

  const requestEmailCode = async (normalizedEmail: string) => {
    if (!normalizedEmail) {
      throw new Error('Informe seu e-mail para receber o código.');
    }

    authDebug('otp_request:start', { email: normalizedEmail });
    const { error: otpError } = await runWithRetry(
      'otp_send_code',
      () =>
        supabase.auth.signInWithOtp({
          email: normalizedEmail,
          options: {
            shouldCreateUser: false,
          },
        }),
      'O envio do código demorou demais. Verifique sua conexão e tente novamente.'
    );

    if (otpError) {
      throw otpError;
    }

    authDebug('otp_request:done', { email: normalizedEmail });
    setOtpRequestedEmail(normalizedEmail);
    setOtpCode('');
    setNotice('Enviamos um código de acesso para o seu e-mail. Digite esse código para entrar.');
  };

  const verifyEmailCode = async (normalizedEmail: string) => {
    const token = otpCode.trim();

    if (!normalizedEmail) {
      throw new Error('Informe seu e-mail para validar o código.');
    }

    if (token.length < 6) {
      throw new Error('Digite o código recebido no e-mail para continuar.');
    }

    authDebug('otp_verify:start', { email: normalizedEmail, tokenLength: token.length });
    const { data, error: verifyError } = await runWithRetry(
      'otp_verify_code',
      () =>
        supabase.auth.verifyOtp({
          email: normalizedEmail,
          token,
          type: 'email',
        }),
      'A validação do código demorou demais. Tente novamente.'
    );

    if (verifyError) {
      throw verifyError;
    }

    const accessToken =
      data.session?.access_token || (await supabase.auth.getSession()).data.session?.access_token;
    const resolvedUser = data.user || (await supabase.auth.getUser()).data.user;

    if (!accessToken || !resolvedUser) {
      throw new Error('Não foi possível validar o código. Solicite um novo e tente novamente.');
    }

    authDebug('otp_verify:done', { hasSession: Boolean(accessToken), hasUser: Boolean(resolvedUser) });
    await runSetupForToken(accessToken);
    onLoginSuccess(resolvedUser);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      authDebug('auth_submit:start', {
        mode: isLogin ? 'login' : 'signup',
        method: loginMethod,
        otpStage: otpRequestedEmail ? 'verify' : 'send',
        email: normalizedEmail,
      });

      if (isLogin && loginMethod === 'otp') {
        if (otpRequestedEmail) {
          await verifyEmailCode(otpRequestedEmail || normalizedEmail);
        } else {
          await requestEmailCode(normalizedEmail);
        }
        return;
      }

      if (!isLogin) {
        const validationError = validateSignup();
        if (validationError) {
          setError(validationError);
          setLoading(false);
          return;
        }
      }

      let result: any;
      if (isLogin) {
        result = await runWithRetry(
          'password_login',
          () => supabase.auth.signInWithPassword({ email: normalizedEmail, password }),
          'O login demorou demais. Verifique sua conexão e tente novamente.'
        );
      } else {
        result = await runWithRetry(
          'signup',
          () =>
            supabase.auth.signUp({
              email: normalizedEmail,
              password,
              options: {
                emailRedirectTo: buildClientRedirectUrl('/auth/confirm'),
                data: {
                  first_name: firstName.trim(),
                  last_name: lastName.trim(),
                  full_name: `${firstName.trim()} ${lastName.trim()}`.trim(),
                },
              },
            }),
          'A criação da conta demorou demais. Verifique sua conexão e tente novamente.'
        );
      }

      if (result.error) throw result.error;

      const accessToken =
        result.data.session?.access_token ||
        (await supabase.auth.getSession()).data.session?.access_token;

      if (accessToken && result.data.user) {
        await runSetupForToken(accessToken);
        onLoginSuccess(result.data.user);
        return;
      }

      if (!isLogin) {
        setPendingConfirmationEmail(normalizedEmail);
        setNotice(
          'Conta criada com sucesso. Enviamos um e-mail de confirmação para continuar seu acesso.'
        );
        setIsLogin(true);
        setPassword('');
        return;
      }

      throw new Error('Não foi possível iniciar sessão. Tente novamente.');
    } catch (err: any) {
      const errorMessage = String(err?.message || 'Não foi possível fazer login. Tente novamente.');
      authDebug('auth_submit:failed', { message: errorMessage });
      setError(errorMessage);
    } finally {
      authDebug('auth_submit:finally', { loading: false });
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const callbackUrl = buildClientRedirectUrl('/auth/callback');
      authDebug('oauth_google:start', { callbackUrl, origin: window.location.origin });
      const { error } = await runWithRetry(
        'oauth_google',
        () =>
          supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: callbackUrl,
              queryParams: {
                access_type: 'offline',
                prompt: 'consent',
              },
            },
          }),
        'O login com Google demorou demais. Tente novamente.'
      );
      if (error) throw error;
      authDebug('oauth_google:redirecting', { callbackUrl });
    } catch (err: any) {
      const rawMessage = String(err?.message || '');
      authDebug('oauth_google:failed', { message: rawMessage || 'erro inesperado' });
      if (/unsupported provider|provider is not enabled|oauth/i.test(rawMessage)) {
        setError(
          'Google OAuth não está habilitado no Supabase. Ative o provider Google e configure a Redirect URL /auth/callback.'
        );
      } else if (/redirect|callback|redirect_uri_mismatch/i.test(rawMessage)) {
        setError(
          `Redirect URI inválida. Configure ${buildClientRedirectUrl('/auth/callback')} nas URLs permitidas do Supabase.`
        );
      } else {
        setError(rawMessage || 'Falha ao iniciar login com Google.');
      }
      setLoading(false);
    }
  };

  const trocarModo = () => {
    setError(null);
    setNotice(null);
    setIsLogin(!isLogin);
    setLoginMethod('password');
    setOtpCode('');
    setOtpRequestedEmail('');
    setPassword('');
  };

  const textoBotao = loading
    ? 'Aguarde...'
    : !isLogin
      ? 'Criar conta grátis'
      : loginMethod === 'otp'
        ? otpRequestedEmail
          ? 'Validar código e entrar'
          : 'Receber código por e-mail'
        : 'Entrar';

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      <header className="cj-topo">
        <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" aria-label="Cote Finance AI, página inicial" className="flex h-11 items-center">
            <LogoCoteFinance />
          </Link>
          <Link href="/demo" className="cj-btn cj-btn-ghost cj-btn-app-sm">
            Ver demonstração
          </Link>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl items-start gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,460px)_1fr] lg:py-16">
        <div className="cj-cartao p-6 sm:p-8">
          <div className="space-y-2">
            <p className="cj-eyebrow">
              <span className="cj-pulso" aria-hidden="true" />
              {isLogin ? 'Bem-vindo de volta' : 'Plano grátis, sem cartão'}
            </p>
            <h1 className="text-[1.75rem] font-bold leading-tight tracking-[-0.03em]">
              {isLogin ? 'Entre na sua conta' : 'Crie sua conta grátis'}
            </h1>
            <p className="text-[0.98rem] leading-relaxed text-[var(--text-secondary)]">
              {isLogin
                ? loginMethod === 'otp'
                  ? 'Receba um código no e-mail e entre sem precisar da senha.'
                  : 'Continue de onde parou.'
                : 'Comece a organizar o dinheiro da casa em poucos minutos.'}
            </p>
          </div>

          {isLogin ? (
            <div role="group" aria-label="Forma de entrar" className="mt-6 grid grid-cols-2 gap-1 rounded-full border border-[var(--border-default)] bg-[var(--bg-app)] p-1">
              {(
                [
                  { valor: 'password', rotulo: 'Com senha' },
                  { valor: 'otp', rotulo: 'Código por e-mail' },
                ] as const
              ).map((opcao) => (
                <button
                  key={opcao.valor}
                  type="button"
                  aria-pressed={loginMethod === opcao.valor}
                  onClick={() => {
                    setLoginMethod(opcao.valor);
                    setPassword('');
                    setOtpCode('');
                    setOtpRequestedEmail('');
                    setError(null);
                    setNotice(null);
                  }}
                  className={cn(
                    'min-h-11 rounded-full px-3 text-[0.92rem] font-semibold transition',
                    loginMethod === opcao.valor
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-soft)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {opcao.rotulo}
                </button>
              ))}
            </div>
          ) : null}

          <form onSubmit={handleAuth} className="mt-6 space-y-4">
            {!isLogin ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Campo rotulo="Nome">
                  <Entrada
                    type="text"
                    required
                    autoComplete="given-name"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Seu nome"
                  />
                </Campo>
                <Campo rotulo="Sobrenome">
                  <Entrada
                    type="text"
                    required
                    autoComplete="family-name"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Seu sobrenome"
                  />
                </Campo>
              </div>
            ) : null}

            <Campo rotulo="E-mail">
              <Entrada
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@exemplo.com"
              />
            </Campo>

            {!isLogin || loginMethod === 'password' ? (
              <Campo rotulo="Senha" ajuda={isLogin ? undefined : 'Use pelo menos 8 caracteres, com letras e números.'}>
                <Entrada
                  type="password"
                  required
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isLogin ? 'Digite sua senha' : 'Crie uma senha'}
                />
              </Campo>
            ) : (
              <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-tertiary)] p-4">
                <div className="space-y-1">
                  <p className="font-semibold">{otpRequestedEmail ? 'Digite o código recebido' : 'Receba um código de acesso'}</p>
                  <p className="text-[0.9rem] leading-relaxed text-[var(--text-secondary)]">
                    {otpRequestedEmail
                      ? `Enviamos o código para ${otpRequestedEmail}.`
                      : 'Enviamos um código para o seu e-mail. Ele serve para entrar sem senha.'}
                  </p>
                </div>
                {otpRequestedEmail ? (
                  <Campo rotulo="Código">
                    <Entrada
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\s+/g, ''))}
                      placeholder="Código de 6 dígitos"
                    />
                  </Campo>
                ) : null}
              </div>
            )}

            {!isLogin && password ? (
              <ul className="space-y-1.5 text-[0.9rem]" aria-label="Requisitos da senha">
                {passwordChecks.map((rule) => (
                  <li key={rule.label} className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex size-5 items-center justify-center rounded-full',
                        rule.valid ? 'bg-[color:var(--success-bg)] text-[var(--success)]' : 'bg-[var(--bg-secondary)] text-[var(--text-muted)]'
                      )}
                      aria-hidden="true"
                    >
                      <Check size={13} />
                    </span>
                    <span className={rule.valid ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}>
                      {rule.label}
                      <span className="sr-only">{rule.valid ? ' (ok)' : ' (pendente)'}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}

            {!isLogin ? (
              <div className="flex items-start gap-3 text-[0.92rem] leading-relaxed text-[var(--text-secondary)]">
                <input
                  id="aceite-termos"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-1 size-5 shrink-0 accent-[var(--primary)]"
                />
                <label htmlFor="aceite-termos">
                  Li e aceito os{' '}
                  <Link href="/termos-de-uso" target="_blank" rel="noreferrer" className="font-semibold text-[var(--primary-strong)] underline-offset-2 hover:underline">
                    termos de uso
                  </Link>{' '}
                  e a{' '}
                  <Link href="/politica-de-privacidade" target="_blank" rel="noreferrer" className="font-semibold text-[var(--primary-strong)] underline-offset-2 hover:underline">
                    política de privacidade
                  </Link>
                  .
                </label>
              </div>
            ) : null}

            {notice ? <Aviso tom="sucesso">{notice}</Aviso> : null}
            {error ? <Aviso tom="erro">{traduzErroAuth(error)}</Aviso> : null}

            <Botao type="submit" larguraTotal carregando={loading}>
              {textoBotao}
            </Botao>

            {pendingConfirmationEmail ? (
              <Botao variante="texto" larguraTotal onClick={handleResendConfirmation} disabled={loading}>
                Não recebeu o e-mail? Reenviar confirmação
              </Botao>
            ) : null}

            {isLogin && loginMethod === 'otp' && otpRequestedEmail ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Botao
                  variante="texto"
                  tamanho="sm"
                  disabled={loading}
                  onClick={async () => {
                    if (loading) return;
                    setLoading(true);
                    setError(null);
                    setNotice(null);
                    try {
                      await requestEmailCode(otpRequestedEmail);
                    } catch (err: any) {
                      setError(err?.message || 'Não foi possível reenviar o código.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                >
                  Reenviar código
                </Botao>
                <Botao
                  variante="texto"
                  tamanho="sm"
                  onClick={() => {
                    setOtpRequestedEmail('');
                    setOtpCode('');
                    setError(null);
                    setNotice(null);
                  }}
                >
                  Usar outro e-mail
                </Botao>
              </div>
            ) : null}
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center" aria-hidden="true">
              <div className="w-full border-t border-[var(--border-default)]" />
            </div>
            <p className="relative mx-auto w-fit bg-[var(--bg-surface)] px-3 text-[0.85rem] font-semibold text-[var(--text-muted)]">ou</p>
          </div>

          <Botao variante="fantasma" larguraTotal onClick={handleGoogleLogin} disabled={loading}>
            Continuar com Google
          </Botao>

          <p className="mt-6 text-center text-[0.95rem] text-[var(--text-secondary)]">
            {isLogin ? 'Ainda não tem conta?' : 'Já tem uma conta?'}{' '}
            <button
              type="button"
              onClick={trocarModo}
              className="inline-flex min-h-11 items-center font-bold text-[var(--primary-strong)] underline-offset-2 hover:underline"
            >
              {isLogin ? 'Criar conta grátis' : 'Entrar'}
            </button>
          </p>
        </div>

        <div className="hidden lg:block">
          <div className="painel-marca" aria-hidden="true">
            <p className="painel-marca-rot">Como funciona</p>
            <p className="painel-marca-t">Você fala o gasto. O mês se organiza sozinho.</p>
            <div className="painel-marca-chat">
              <p className="painel-marca-bolha">&ldquo;paguei 187 de luz&rdquo;</p>
              <div className="painel-marca-lanc">
                <span className="painel-marca-ok">
                  <Check size={14} /> Conta de luz paga
                </span>
                <span className="painel-marca-v">R$ 187,00</span>
                <span className="painel-marca-s">Próxima conta: internet, dia 15</span>
              </div>
            </div>
            <ol className="painel-marca-passos">
              {['Crie a conta grátis', 'Diga quanto entra por mês', 'Cadastre as contas fixas', 'Mande o primeiro gasto'].map((t, k) => (
                <li key={t}>
                  <span>{k + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
          <ul className="mt-6 space-y-2.5 text-[0.98rem] text-[var(--text-secondary)]">
            {['Plano grátis sem cartão', 'Anote gastos no app ou pelo WhatsApp', 'Sem senha de banco: você decide o que registrar'].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <Check size={18} className="text-[var(--success-icon)]" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
