# Scanner compartilhado para todas as IAs

Pasta preparada para a futura animação única de GPT, DeepSeek, Claude e Gemini. O arquivo-base `todas-ias-scanner-canvas.js` já referencia os IDs existentes (`historyGrid` e `gptParticleCanvas`) e reconhece os valores de modelo usados pelo módulo (`gpt`, `deepseek`, `claude`, `gemini`).

**Ainda não está conectado ao `index.html` de propósito.** Os quatro scanners atuais continuam intactos. Conectar esse arquivo agora junto com eles faria mais de uma animação desenhar no mesmo canvas. Quando você enviar o prompt/ideia da animação, implemento aqui e depois faço a integração sem substituir suas versões atuais antes da validação.
