# GO PLAY — Modernização visual e navegação

Esta versão adiciona uma camada de interface progressiva, preservando os módulos e os arquivos de lógica já existentes.

## O que mudou

- Novo Design System em `design-system.css`, com tokens de cor, superfícies, bordas, raios, sombras, transições e ajustes responsivos.
- Menu hambúrguer com navegação interna entre Painel Mega Sic e Agentes de IA.
- Os quatro agentes permanecem juntos na mesma área e são movidos para uma visualização independente sem recarregar a página.
- Central de notificações no painel Mega Sic recebe os eventos de entrada emitidos pelos agentes, mantendo o aviso flutuante existente.
- Preferência de modo claro/escuro persistida localmente.
- Preferências de áudio dos scanners: volume e ativação/desativação independente, sem substituir o controle de som geral.
- O segundo cartão da seleção de jogos virou um espaço genérico de “Novo jogo / Em breve”, sem manter Football Blitz como opção visível.
- Respeito a `prefers-reduced-motion` e melhorias de foco/feedback para teclado e toque.

## Arquivos adicionados/alterados

- Adicionado: `design-system.css`
- Adicionado: `ui-shell.js`
- Adicionado: este documento
- Alterado: `painel.html`
- Alterado: `agentes-ia.js` (emissão de evento de entrada para a central do painel)
- Alterado: `scanner-sound.js` (controle independente de áudio dos scanners e exposição para as preferências)
- Alterado: `escolha-jogo.html` (cartão genérico para jogo futuro)

## Preservação

Os módulos de scanner, análise multimodelo, limites, login, Firebase, sincronização em nuvem, navegação integrada e agentes não foram reescritos. Não houve publicação, commit ou push.

## Validação executada

- `node --check` em todos os arquivos JavaScript do projeto: passou.
- Parse do novo CSS com `tinycss2`: sem erros.
- `node --test tests/qia-cloud.test.js`: passou.
- Tentativa de teste visual automatizado em Chromium: bloqueada pelo ambiente de execução; precisa de validação visual no navegador real antes de publicar.
