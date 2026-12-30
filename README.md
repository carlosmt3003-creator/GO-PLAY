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

O scanner do ChatGPT usa uma animação Canvas decorativa, com partículas circulares em distribuição aproximada de 48% azul, 47% vermelha e 5% verde, e não representa resultados. Quando existe histórico categórico real, os percentuais são frequências observadas, arredondadas de forma complementar para somar 100%, sem apresentá-las como previsão. Nas prévias de GPT, DeepSeek e Claude, se não houver histórico, é exibido um percentual demonstrativo identificado como “TESTE”; ele não representa dado real, análise de IA ou previsão.

ChatGPT e DeepSeek estão liberados. Claude está liberado apenas para teste visual: seu áudio e scanner locais são executados, as partículas são seguidas por uma varredura ascendente e outra descendente que limpa a caixa, e o resultado aparece no final. Quando existe histórico categórico, o módulo exibe as frequências locais; sem histórico, segue a lógica demonstrativa de GPT/DeepSeek e marca o resultado como “TESTE”. Não há conexão nem chamadas ao Claude, e o valor demonstrativo não é uma resposta nem uma previsão. Gemini e “Todas as IAs” permanecem indisponíveis.

## Áudio local

`audio/scanner_interface.mp3` é o efeito local principal de ChatGPT/DeepSeek. `audio/audios_juntos.mp3` é o áudio fornecido pelo usuário para o teste visual Claude; toca até terminar, quando a prévia é concluída. `audio/audio_extraido_2.mp3` permanece no pacote sem ser usado por esta sequência.
