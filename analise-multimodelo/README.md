# Análise Multimodelo — integração GoPlay

Esta pasta contém o módulo isolado em `index.html`, `style.css` e `script.js`. O painel autenticado o abre em um `iframe` a partir de `painel.html`; o `index.html` principal do GoPlay não deve ser substituído, pois é a entrada/login do site.

## Fonte de histórico

O painel não expõe atualmente uma lista numérica de resultados reais. O módulo aceita um array em `window.GOPLAY_ANALISE_HISTORICO`, definido na janela principal, em ordem cronológica do mais antigo para o mais recente. Os itens podem ser números ou objetos com `numero`, `number`, `valor` ou `value`. Sem esse array, a interface mostra “Histórico real ainda não está conectado” e não inventa resultados nem estatísticas.

Exemplo de contrato para integração futura, usando somente dados reais do provedor do jogo:

```js
window.GOPLAY_ANALISE_HISTORICO = resultadosConfirmados.map(item => item.numero);
```

Não usar dados de demonstração nem resultados sorteados. Se APIs de IA forem conectadas posteriormente, enviar apenas as estatísticas já calculadas e não pedir previsões.

## Áudio local

`audio/audio_extraido_2.mp3` foi recebido e é usado em loop durante a varredura. Os arquivos `audio_extraido-1.mp3` (início) e `audio_extraido_3.mp3` (conclusão) ainda não foram fornecidos; o código os trata como opcionais e não interrompe a análise se estiverem ausentes. Coloque-os nesta pasta quando estiverem disponíveis.
