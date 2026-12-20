# Análise Certeira — integração GoPlay

Esta pasta contém o módulo isolado em `index.html`, `style.css` e `script.js`. O painel autenticado o abre em um `iframe` a partir de `painel.html`; o `index.html` principal do GoPlay não deve ser substituído, pois é a entrada/login do site.

## Fonte de resultados

O painel principal ainda não fornece histórico real categórico de vencedores. Quando o provedor oficial for integrado, `window.GOPLAY_ANALISE_HISTORICO` deve retornar os resultados confirmados do jogo ativo: `banca`/`player` para Mega Sic e `mandante`/`visitante` para Football Blitz. Cada item pode ser uma dessas strings ou um objeto com `resultado`, `outcome`, `winner`, `lado`, `side` ou `equipe`.

Exemplo ilustrativo do contrato (substituir pelos resultados confirmados do provedor, nunca por dados de demonstração):

```js
window.GOPLAY_ANALISE_HISTORICO = resultadosConfirmados;
// Mega Sic: [{ resultado: "banca" }, { resultado: "player" }]
// Football Blitz: [{ resultado: "mandante" }, { resultado: "visitante" }]
```

O painel removeu o resumo de estatísticas numéricas. O scanner do ChatGPT usa uma animação Canvas decorativa, com partículas circulares em distribuição aproximada de 48% azul, 47% vermelha e 5% verde, e não representa resultados. Os percentuais só são exibidos quando existe histórico categórico real; são frequências observadas, arredondadas de forma complementar para somar 100%, sem forçar uma faixa nem apresentá-las como previsão. Sem a fonte, a tela informa que os dados não estão conectados.

Nesta etapa, somente o ChatGPT está liberado para a Análise Certeira; DeepSeek, Claude, Gemini e “Todas as IAs” permanecem indisponíveis. O cooldown do ChatGPT está desativado temporariamente para testes. A análise e a animação são executadas localmente, sem chamadas reais a provedores de IA.

## Áudio local

`audio/scanner_interface.mp3` é o efeito local principal, com aproximadamente cinco segundos, tocado uma vez por análise. `audio/audio_extraido_2.mp3` (enviado pelo usuário) permanece no pacote, mas não é tocado pela nova sequência. Os arquivos de início e conclusão não são necessários para essa versão.
