// Mensagens do Supabase Auth chegam em inglês: aqui viram português claro para a tela de entrar e cadastrar.
const MAPA: Array<[RegExp, string]> = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos. Confira e tente de novo, ou entre com o código por e-mail.'],
  [/email not confirmed/i, 'Confirme o seu e-mail antes de entrar. Procure a mensagem da Cote Finance na caixa de entrada ou no spam.'],
  [/user already registered|already been registered/i, 'Este e-mail já tem conta. Entre com a sua senha ou com o código por e-mail.'],
  [/password should be|password is too short|weak password/i, 'A senha é curta demais. Use pelo menos 8 caracteres, com letras e números.'],
  [/rate limit|too many requests|you can only request this after/i, 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'],
  [/token has expired|otp_expired|invalid.*(otp|token)|expired or is invalid/i, 'O código expirou ou está errado. Peça um novo código.'],
  [/failed to fetch|networkerror|network request failed|load failed/i, 'Sem conexão com o servidor. Confira a internet e tente de novo.'],
  [/signups? not allowed|signup is disabled/i, 'O cadastro está fechado no momento. Tente mais tarde.'],
  [/unable to validate email|invalid email|email address .* is invalid/i, 'E-mail inválido. Confira o endereço digitado.'],
  [/user not found/i, 'Não achamos uma conta com este e-mail. Confira o endereço ou crie uma conta grátis.'],
];

export function traduzErroAuth(mensagem: string | null | undefined): string {
  const m = String(mensagem || '').trim();
  if (!m) return 'Não foi possível concluir agora. Tente de novo em instantes.';
  for (const [re, pt] of MAPA) if (re.test(m)) return pt;
  // sobrou texto técnico em inglês: mostra uma frase genérica em vez de jargão
  const pareceIngles = /^[\x20-\x7E]+$/.test(m) && /\b(the|is|not|error|invalid|failed|unable|request|user|email)\b/i.test(m);
  return pareceIngles ? 'Não foi possível concluir agora. Tente de novo em instantes.' : m;
}
