import * as React from 'react';
import { Aviso } from '@/components/ui/aviso';

/** Faixa do topo das telas do /demo: pode mexer, nada é salvo. */
export function AvisoDemo() {
  return (
    <Aviso tom="info" titulo="Pode mexer à vontade">
      Crie, edite e exclua para ver como funciona. Nada é salvo: tudo volta ao exemplo quando a página recarrega.
    </Aviso>
  );
}
