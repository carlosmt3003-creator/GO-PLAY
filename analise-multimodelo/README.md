# Análise Multimodelo — integração GoPlay

Esta pasta contém o módulo isolado em `index.html`, `style.css` e `script.js`. O painel autenticado o abre em um `iframe` a partir de `painel.html`; o `index.html` principal do GoPlay não deve ser substituído, pois é a entrada/login do site.

## Fonte de resultados

O painel principal ainda não fornece histórico real categórico de vencedores. Quando o provedor oficial for integrado, `window.GOPLAY_ANALISE_HISTORICO` deve retornar os resultados confirmados do jogo ativo: `banca`/`player` para Mega Sic e `mandante`/`visitante` para Football Blitz. Cada item pode ser uma dessas strings ou um objeto com `resultado`, `outcome`, `winner`, `lado`, `side` ou `equipe`.

Exemplo ilustrativo do contrato (substituir pelos resultados confirmados do provedor, nunca por dados de demonstração):

```js
window.GOPLAY_ANALISE_HISTORICO = resultadosConfirmados;
// Mega Sic: [{ resultado: "banca" }, { resultado: "player" }]
// Football Blitz: [{ resultado: "mandante" }, { resultado: "visitante" }]
```

O painel removeu o resumo de estatísticas numéricas. A grade de 30 pontos é decorativa, com seis pontos verdes, e não representa resultados. Os percentuais só são exibidos quando existe histórico categórico real; são frequências observadas, arredondadas de forma complementar para somar 100%, sem forçar uma faixa nem apresentá-las como previsão. Sem a fonte, a tela informa que os dados não estão conectados.

Os quatro modelos continuam sendo etapas visuais locais, sem chamadas reais a provedores de IA. O intervalo de 30 minutos é independente por modelo e por jogo; selecionar “Todas as IAs” usa e bloqueia as quatro. Um modelo bloqueado não impede o uso dos demais.

## Áudio local

`audio/scanner_interface.mp3` é o efeito local principal, com aproximadamente cinco segundos, tocado uma vez por análise. `audio/audio_extraido_2.mp3` (enviado pelo usuário) permanece no pacote, mas não é tocado pela nova sequência. Os arquivos de início e conclusão não são necessários para essa versão.
