/* Ajudantes de áudio do assistente: os mesmos do app antigo (formato de gravação preferido, Blob para base64 e
   base64 para Blob). Só rodam no navegador. */

const FORMATOS_GRAVACAO = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg'];

/** Primeiro formato que o navegador sabe gravar, ou '' quando ele decide sozinho. */
export function formatoDeGravacao() {
  if (typeof MediaRecorder === 'undefined') return '';
  return FORMATOS_GRAVACAO.find((formato) => MediaRecorder.isTypeSupported(formato)) || '';
}

export function navegadorGravaAudio() {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function blobParaBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = () => reject(new Error('Não consegui ler o áudio gravado.'));
    leitor.onloadend = () => {
      const resultado = typeof leitor.result === 'string' ? leitor.result : '';
      const [, base64] = resultado.split(',');
      if (!base64) {
        reject(new Error('Não consegui converter o áudio gravado.'));
        return;
      }
      resolve(base64);
    };
    leitor.readAsDataURL(blob);
  });
}

export function base64ParaBlob(base64: string, tipo: string) {
  try {
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let indice = 0; indice < binario.length; indice += 1) {
      bytes[indice] = binario.charCodeAt(indice);
    }
    return new Blob([bytes], { type: tipo });
  } catch {
    return null;
  }
}
