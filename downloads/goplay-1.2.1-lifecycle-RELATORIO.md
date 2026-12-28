# GO PLAY — Correção de ciclo de vida e estado

## Causa raiz identificada

O módulo `analise-multimodelo/script.js` dependia de `setTimeout` e `setInterval` para concluir análises e atualizar o contador. Embora parte do estado fosse salva, a análise pendente guardava somente os modelos e o resultado ativo guardava principalmente `remainingMs`. Quando a WebView era suspensa ou destruída, o aplicativo não tinha informação suficiente para reconstruir a análise e podia reiniciar ou perder o prazo.

Também foi encontrado um caminho de demonstração que gerava percentuais aleatórios quando não havia histórico real. Esse caminho foi removido.

## Correções implementadas

- Análise pendente persistida com `startedAt`, `deadline`, `analysisResults` e modelos selecionados.
- Resultado ativo persistido com `expiresAt` absoluto.
- Retomada recalcula o tempo pela diferença entre `Date.now()` e o vencimento.
- Análise já expirada é finalizada uma única vez ao retornar.
- Análise ainda em andamento é retomada apenas pelo tempo restante, sem duplicar consumo ou criar nova entrada.
- Resultado expirado não reaparece como entrada nova.
- `visibilitychange` e `pageshow` reconstruem timers e atualizam controles.
- `MainActivity` passou a implementar `onPause()` e `onResume()` para o ciclo de vida da WebView.
- O cache do script da Análise Certeira foi versionado.
- Percentuais só aparecem com histórico real; sem histórico o resultado informa indisponibilidade.
- `android-update.json` foi atualizado para versionCode 4.

## APK

- Package: `br.com.gouveiafrontier.goplay`
- Version code: `4`
- Version name: `1.2.1-lifecycle`
- URL: `https://gouveiafrontier.com.br/downloads/goplay-1.2.1-lifecycle.apk`
- SHA-256: `c61a33b077433bc84bc627cd9aee56cf33ee969cb59d1d1b1785c270b20b2e20`
- Assinatura APK v2: válida

## Testes executados

1. Cálculo absoluto após 10 segundos de um prazo de 25 segundos: 15 segundos restantes — aprovado.
2. Cálculo absoluto após 30 segundos: prazo expirado — aprovado.
3. Verificação de que o retorno não reinicia o prazo — aprovado por teste determinístico.
4. Sintaxe do `script.js`: aprovada com `node --check`.
5. Sintaxe do `android-updater.js`: aprovada com `node --check`.
6. Manifesto JSON: aprovado com `python -m json.tool`.
7. Compilação `assembleRelease`: concluída com sucesso.
8. Package ID, versionCode e assinatura APK: conferidos.
9. Oito cenários de alternância real entre aplicativos, bloqueio de tela, perda de internet e encerramento forçado não puderam ser executados neste ambiente porque não há dispositivo ou emulador Android conectado.

## Limitações honestas

O projeto não possui backend de IA identificado. A função atual `calculateDistribution` usa o histórico local `GOPLAY_ANALISE_HISTORICO`; não foram encontradas chamadas de API de IA, WebSocket ou `AbortController` no módulo. Portanto, a correção recupera o estado local real, mas não pode recuperar uma execução de IA externa que não existe neste código.

Também não é possível garantir execução contínua de JavaScript enquanto o Android encerra o processo. A garantia implementada é a reconstrução correta pelo timestamp quando o aplicativo retorna.
