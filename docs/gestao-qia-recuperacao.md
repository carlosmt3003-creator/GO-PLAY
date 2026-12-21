# Gestão QIA: sincronização e recuperação

## O que foi adicionado

A Gestão QIA continua usando seus controles existentes — banca inicial, meta, dias, stop win/loss, movimentações, projeção e gráficos — e passa a salvar automaticamente em `localStorage` e IndexedDB, solicitar `navigator.storage.persist()`, manter uma fila local enquanto está offline e sincronizar com um Web App do Apps Script. O módulo também adiciona código de recuperação copiável, restauração em outro aparelho, backup JSON completo, status de sincronização e arquivamento confirmado de ciclos antes de zerar a banca.

O status é exibido exatamente como **“Salvo na nuvem”**, **“Salvo só no aparelho”** ou **“Erro ao salvar”**. Só considere a recuperação entre aparelhos pronta depois que **“Salvo na nuvem”** aparecer e o código tiver sido guardado fora do aparelho.

## Publicar o Apps Script

1. Abra [script.google.com](https://script.google.com/) na conta Google que deverá ser proprietária da planilha e do Web App. Crie um projeto independente, por exemplo, **GO PLAY — Gestão QIA**.
2. Abra o arquivo `Code.gs` deste repositório e copie o conteúdo completo para o editor do projeto. Salve.
3. No seletor de função do editor, escolha `setup` e clique em **Executar**. Autorize o acesso solicitado à planilha. Essa etapa cria uma planilha privada chamada **GO PLAY — Gestão QIA (recuperação)** e a aba `Backups`. A planilha fica na conta proprietária; não a compartilhe publicamente.
4. Clique em **Implantar → Nova implantação**. Selecione **App da Web**. Configure:
   - **Executar como:** você (proprietária do script).
   - **Quem pode acessar:** **Qualquer pessoa**.
5. Clique em **Implantar**, conclua a autorização e copie a URL terminada em `/exec` (não use a URL de teste `/dev`). Se a conta Google bloquear “Qualquer pessoa”, o endpoint público não poderá funcionar até essa restrição ser resolvida pelo administrador/conta.
6. Abra o GO PLAY em `https://gouveiafrontier.com.br/painel.html`, entre em **GESTÃO COM IA → Proteção e sincronização → Conectar Google Apps Script**, cole a URL `/exec` e clique em **Salvar URL e sincronizar**. O status deve passar para **“Salvo na nuvem”**.
7. Copie o código de recuperação e guarde-o em um local seguro fora do telefone. O código é uma chave aleatória de 256 bits: quem o tiver poderá ler/restaurar os dados associados. O navegador envia o hash SHA-256 do código, não o código em texto aberto. A planilha não deve ser compartilhada.

A Web App permite acesso anônimo somente ao endpoint; a chave de recuperação é necessária para acessar cada conjunto de dados. Não publique o código em mensagens, capturas de tela ou páginas públicas. O acesso “Qualquer pessoa” é um requisito do navegador para sincronização sem login; a planilha permanece privada.

## Teste de restauração após sete dias

Faça o teste primeiro com dados de teste, não com informações que você não possa perder. Exporte também um backup JSON antes de limpar os dados locais.

1. Na Gestão QIA, configure uma banca inicial, uma meta e **Período (dias) = 7**. Preencha stop win e stop loss se quiser verificar também esses campos.
2. Registre sete movimentações, uma em cada data de um período de sete dias. Use descrições distintas, por exemplo `Teste dia 1` até `Teste dia 7`, para conferir cada registro na tabela e no gráfico de evolução.
3. Aguarde o status **“Salvo na nuvem”**. Copie o código de recuperação e confirme que o backup JSON também pode ser exportado.
4. Limpe os dados do site/aplicativo `gouveiafrontier.com.br` no navegador (isso remove `localStorage` e IndexedDB). Não apague a planilha nem o projeto Apps Script. Ao reabrir, o navegador pode gerar um código local novo; isso é esperado.
5. Em **Conectar Google Apps Script**, cole novamente a mesma URL `/exec` — a URL local também foi apagada. Em **Restaurar em outro aparelho**, cole o código antigo e clique em **Restaurar**. Se preferir, faça este passo em outro celular com o painel aberto.
6. Confirme que o status voltou para **“Salvo na nuvem”**, que o período continua em 7 dias, os valores de banca/meta/stop foram recuperados, as sete movimentações reaparecem e os gráficos/projeção carregam.

A sincronização une movimentações por ID, respeita exclusões com marcadores de exclusão, escolhe configurações pelo timestamp individual e une ciclos arquivados. Portanto, uma cópia offline antiga não substitui silenciosamente registros mais novos. Se o celular ficar sem internet, o estado permanece no aparelho e o último snapshot pendente é reenviado quando a conexão voltar.

## CORS, limites e recuperação manual

O cliente envia POST como `text/plain;charset=utf-8` e em modo sem leitura da resposta CORS para evitar o preflight `OPTIONS`. Como o Content Service pode redirecionar a resposta para `script.googleusercontent.com`, a confirmação de gravação é feita com uma leitura JSONP somente de leitura, validando um token de sincronização. A documentação oficial descreve `doGet`/`doPost` e a implantação de Web Apps em [Apps Script Web Apps](https://developers.google.com/apps-script/guides/web) e o redirecionamento do Content Service em [Content Service](https://developers.google.com/apps-script/guides/content).

O código de recuperação e a URL do Web App ficam no armazenamento do aparelho para conveniência; ao limpar dados do site, será necessário colar a URL novamente. A API `navigator.storage.persist()` é uma solicitação do navegador e não uma garantia: a cópia na nuvem e o backup JSON continuam importantes. O limite do código atual para um snapshot é 45.000 caracteres por registro; exporte JSON se o histórico crescer além disso.

## Estado da validação desta entrega

O repositório inclui um teste automatizado de contrato com um simulador local dos serviços do Apps Script: envia um ciclo com sete dias, simula a perda do armazenamento local, recupera pelo hash do código e verifica que uma cópia offline antiga não apaga dados mais novos. Esse teste valida o código e a regra de mesclagem; **não é um teste de um Web App real**.

A conta Google não está autenticada no ambiente desta edição, então não foi possível implantar o Apps Script nem executar o teste real de limpeza/restauração contra a planilha. O teste real descrito acima só poderá ser marcado como concluído depois de publicar o projeto na sua conta e informar/instalar a URL `/exec` no painel.
