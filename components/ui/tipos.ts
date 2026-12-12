import type * as React from 'react';

/** Componente de ícone (lucide-react). O projeto declara o pacote sem tipos (lucide-react.d.ts), por isso o tipo é local. */
export type Icone = React.ComponentType<{ size?: number | string; className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
