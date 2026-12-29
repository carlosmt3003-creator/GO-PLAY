# Análise Certeira — módulo GoPlay

Esta pasta contém o módulo isolado em `index.html`, `style.css` e `script.js`. O painel autenticado o abre em um `iframe` a partir de `painel.html`; o `index.html` principal do GoPlay não deve ser substituído, pois é a entrada/login do site.

## Estado atual e fonte de resultados

O scanner é uma simulação visual local. Ele não consulta ChatGPT, Claude, Gemini ou DeepSeek, e os nomes exibidos são apenas identidades visuais. Não há integração com APIs desses provedores nesta tela.

O painel principal ainda não fornece histórico real categórico de vencedores. Quando o provedor oficial for integrado, `window.GOPLAY_ANALISE_HISTORICO` deve retornar os resultados confirmados do jogo ativo: `banca`/`player` para Mega Sic e `mandante`/`visitante` para Football Blitz. Cada item pode ser uma dessas strings ou um objeto com `resultado`, `outcome`, `winner`, `lado`, `side` ou `equipe`.

```js
window.GOPLAY_ANALISE_HISTORICO = resultadosConfirmados;
// Mega Sic: [{ resultado: "banca" }, { resultado: "player" }]
// Football Blitz: [{ resultado: "mandante" }, { resultado: "visitante" }]
```

Com uma amostra válida, a tela informa as frequências observadas nos últimos 30 resultados confirmados, compartilhadas entre as quatro identidades visuais. Elas são estatísticas descritivas, não respostas individualizadas de IA, previsões ou recomendações. Sem histórico real, percentuais e níveis de gale não são exibidos nem sorteados; a interface informa que os dados não estão conectados. A narração só fala quando há uma amostra real e descreve a frequência, sem recomendar entradas.

## Scanner e acessibilidade

O scanner Canvas usa números, cores, animações e áudio apenas como elementos visuais. Ao terminar a animação/áudio, o resultado é mostrado imediatamente; há um temporizador de segurança caso o evento de término não ocorra. Os arquivos de áudio usados ficam em `audio/v4/` e carregam apenas os metadados inicialmente. A preferência por movimento reduzido continua respeitada.
