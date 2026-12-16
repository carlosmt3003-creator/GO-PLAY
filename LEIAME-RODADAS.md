# Controle de rodadas — GO PLAY

Arquivos novos: rodadas.js, rodadas.css, rodadas.test.js
Arquivos alterados: painel.html (2 linhas) e script.js (3 pontos).

## Estado atual
`calibrado: false` em rodadas.js -> nada é bloqueado e o site funciona como antes.
Os tempos do ciclo precisam ser medidos no jogo real (nada foi inventado).

## Como ativar
1. Abra calibrar.html (já traz o jogo junto; ou painel.html?calibrar=1) e, assistindo ao jogo, toque nos 3 botões em cada rodada
   (dados rolando / vencedor apareceu / entradas fecharam). Faça pelo menos 3 rodadas.
2. Copie o bloco "Cole em CONFIG" gerado pelo painel para o topo do rodadas.js.
3. Publique. O indicador (amarelo / verde / vermelho) aparece abaixo do aviso de acesso.

## Limitação
O jogo está em iframe de outro domínio: o resultado NÃO pode ser lido.
A rodada segue o ciclo temporal medido e pode desalinhar se o jogo real variar.

## Testes
node rodadas.test.js
