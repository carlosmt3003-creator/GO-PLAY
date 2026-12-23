# GO PLAY — arquivos dos agentes de IA

Este pacote reúne os arquivos usados pelo painel atual dos agentes.

- `painel.html`: integração do painel de agentes no site (página completa).
- `agentes-ia.js`: controles dos agentes, notificações e escalonamento.
- `agentes-ia.css`: estilos específicos dos cartões e avisos.
- `style.css`: estilos globais necessários ao acabamento visual do painel.
- `version.json`: versão publicada junto desta atualização.

Os robôs são SVGs embutidos em `agentes-ia.js`; não há arquivos de imagem separados para eles.

## Comportamento atual

A sequência segue a ordem visual: Orion → Nova → Apollo → Ultran, pulando agentes inativos. O primeiro sinal mantém a espera inicial de 15–20 segundos. Cada exemplo permanece por 15 segundos; após ele sumir, o próximo aguarda entre 8 e 20 segundos, sem sobreposição. Os sinais continuam identificados no site como demonstrativos.
