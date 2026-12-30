# Scanner compartilhado para todas as IAs

Esta pasta contém o scanner compartilhado fornecido pela usuária, adaptado para os IDs reais do módulo: `historyGrid` e `gptParticleCanvas`. O modo conjunto usa `data-model="all"`; os temas de modelo individuais também estão reconhecidos no arquivo.

O scanner usa o mesmo áudio de Claude e Gemini: `audio/audios_juntos.mp3?v=2026122024`, com volume igual ao módulo. O áudio começa com a animação e para quando ela termina, quando a análise é encerrada ou quando o botão de silêncio é acionado.

O arquivo está carregado no módulo, mas inicia **somente** quando `data-model="all"`. Assim, os scanners individuais de GPT, DeepSeek, Claude e Gemini continuam funcionando sem sobreposição. O botão “Todas as IAs” está habilitado e apresenta o status “Disponível”.
