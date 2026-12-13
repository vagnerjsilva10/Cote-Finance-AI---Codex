import { ImageResponse } from 'next/og';

// Imagem de compartilhamento da landing, sem foto de pessoa: marca, frase e um lançamento do WhatsApp.
export const alt = 'Cote Finance AI: mande um áudio e o seu mês se organiza sozinho';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Imagem() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: 'linear-gradient(135deg, #0a6cff 0%, #1f7dff 55%, #3aa6ff 100%)', padding: 64, fontFamily: 'sans-serif', color: '#fff' }}>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640 }}>
          <div style={{ fontSize: 34, fontWeight: 800 }}>Cote Finance AI</div>
          <div style={{ display: 'flex', flexDirection: 'column', fontSize: 70, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
            <span>Mande um áudio.</span>
            <span>Seu mês se organiza sozinho.</span>
          </div>
          <div style={{ fontSize: 28, opacity: 0.9 }}>Controle financeiro pelo WhatsApp, com IA. Comece grátis.</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 18, marginLeft: 40, width: 400 }}>
          <div style={{ alignSelf: 'flex-end', background: '#d9fdd3', color: '#14361b', borderRadius: 24, padding: '16px 22px', fontSize: 26 }}>&ldquo;gastei 42,90 no mercado&rdquo;</div>
          <div style={{ display: 'flex', flexDirection: 'column', background: '#fff', color: '#101828', borderRadius: 28, padding: '22px 26px' }}>
            <span style={{ color: '#12b76a', fontSize: 24, fontWeight: 700 }}>Lançado em Alimentação</span>
            <span style={{ fontSize: 56, fontWeight: 800, letterSpacing: -1 }}>R$ 42,90</span>
            <span style={{ color: '#667085', fontSize: 22 }}>68% do que você separou para mercado</span>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
