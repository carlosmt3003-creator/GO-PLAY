# Scanner compartilhado para todas as IAs

Esta pasta contém o scanner compartilhado fornecido pela usuária, adaptado para os IDs reais do módulo: `historyGrid` e `gptParticleCanvas`. Os identificadores de modelo reconhecidos são `gpt`, `deepseek`, `claude`, `gemini` e `all`.

O scanner usa o mesmo áudio de Claude e Gemini: `audio/audios_juntos.mp3?v=2026122024`, com volume igual ao módulo. Ele inicia o áudio quando a animação começa e o pausa/resetta quando a animação termina ou é interrompida.

**O arquivo ainda não está importado pelo `index.html`.** Os quatro scanners atuais continuam intactos. A ativação junto com eles causaria duas animações desenhando no mesmo canvas e poderia duplicar o áudio, pois o módulo principal já gerencia esse som para Claude/Gemini. Para ativar o modo compartilhado, será necessário integrar `data-model="all"` no fluxo central e substituir os imports individuais de forma coordenada.
