# Cote Finance AI Design System

Componentes compartilhados da UI. Os tokens (cores, raios, sombras e fonte) ficam só em `app/globals.css`, no tema claro da cotejuros.com.br.

## Estrutura

- `components`: Card, StatCard, Badge, Button, Alert, Table, Input, Modal, EmptyState, SectionHeader

## Regras globais

- Tema claro: fundo `--bg-app`, cards brancos com raio de 20 px e `--shadow-card`, azul `--accent`, botões em pílula e foco visível
- Proibido: fundo escuro, brilho, vidro (backdrop-blur) e 3D
- Não usar cor fixa (hex/rgb) em componentes de módulo; só variáveis CSS
- Não pintar cards inteiros com semântica; usar acento lateral, selo, ícone, barra ou KPI
- Entradas usam `success`, saídas usam `danger`, saldo usa `accent`, metas usam `goal`, IA usa `info`, risco usa `warning`

## Cores de gráfico

- entradas: `--chart-income`
- saídas: `--chart-expense`
- saldo: `--chart-balance`
- metas: `--chart-goal`
- informação/IA: `--chart-info`
- projeções: `--chart-projection`

## Módulos

- Dashboard: saldo `accent`, entrada `success`, saída `danger`, metas `goal`, IA `info`
- Dívidas: vencida `danger`, risco `warning`, em dia `accent` ou `neutral`, quitada `success`
- Contas fixas: ativa `info` ou `accent`, próxima cobrança `warning`, paga/controlada `success`
- Metas: `goal` como semântica principal
- Assistente IA: `info` como semântica principal
