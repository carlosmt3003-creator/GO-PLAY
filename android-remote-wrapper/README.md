# GO PLAY — Projeto Android reconstruído

Este diretório contém uma reconstrução editável do aplicativo Android GO PLAY. O projeto não é o código-fonte original recuperado: o APK original fornecido continha apenas o binário compilado e os arquivos web empacotados.

## Características

- Nome: GO PLAY
- Package ID: `br.com.gouveiafrontier.goplay`
- Site carregado: `https://gouveiafrontier.com.br`
- Atualização do conteúdo web: automática após recarregar o WebView, porque o conteúdo é carregado remotamente por HTTPS.
- Android: projeto nativo Java com Gradle e Android Gradle Plugin.
- Version code atual: `4`
- Version name atual: `1.2.1-lifecycle`

## Estrutura

- `settings.gradle`: configuração do projeto Gradle.
- `build.gradle`: versão do Android Gradle Plugin.
- `app/build.gradle`: configuração do aplicativo, SDK, package e assinatura.
- `app/src/main/AndroidManifest.xml`: manifesto e permissão de internet.
- `app/src/main/java/.../MainActivity.java`: WebView, navegação, progresso, botão voltar e retomada do ciclo de vida Android.
- `app/src/main/res/values/styles.xml`: tema do aplicativo.
- `build.sh`: script auxiliar de compilação.
- `RECONSTRUCTION-LIST.md`: itens reconstruídos e itens não recuperados.

## Compilar

Requisitos:

- JDK 17 ou superior compatível com o Android Gradle Plugin instalado.
- Android SDK com a plataforma Android 35 e Build Tools 35.0.0.
- Gradle 8.9 ou compatível.

No Linux/macOS:

```bash
export ANDROID_HOME=/caminho/para/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
./build.sh
```

O APK será gerado em:

```text
app/build/outputs/apk/release/app-release.apk
```

## Assinatura

A keystore usada na compilação entregue não está neste pacote por segurança. O APK entregue foi assinado com uma chave nova, pois a chave original do APK 1.1.0 não foi encontrada. Para futuras versões, o responsável deve configurar uma keystore própria por variáveis de ambiente:

```bash
export GOPLAY_KEYSTORE_PASSWORD='senha-da-keystore'
export GOPLAY_KEY_PASSWORD='senha-da-chave'
```

O arquivo `goplay-release.jks` deve existir na raiz do projeto quando for feita uma compilação release. Nunca publique a keystore ou senhas no GitHub.

## Atualizações do site

Alterações de HTML, CSS e JavaScript publicadas em `gouveiafrontier.com.br` entram no aplicativo quando o WebView recarrega a página. Alterações nativas Android continuam exigindo uma nova compilação e distribuição do APK.

## Limitações conhecidas

A reconstrução não recupera o código-fonte Android/Capacitor original, os plugins nativos originais, a chave original de assinatura ou eventuais telas nativas que não estavam preservadas no APK. O contêiner entregue foi implementado para carregar o site remoto com HTTPS, JavaScript, armazenamento DOM, progresso de carregamento, navegação interna do domínio e botão voltar.
