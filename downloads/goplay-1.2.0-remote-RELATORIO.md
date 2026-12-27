# GO PLAY — APK remoto reconstruído

## Resultado

APK compilado com sucesso a partir de um projeto Android reconstruído. O aplicativo carrega o site oficial por HTTPS:

`https://gouveiafrontier.com.br`

O APK não contém `assets/public` nem a cópia local antiga do site. Alterações HTML, CSS e JavaScript publicadas no site passam a ser carregadas pelo aplicativo quando a página é recarregada.

## Metadados

- Package: `br.com.gouveiafrontier.goplay`
- Version code: `3`
- Version name: `1.2.0-remote`
- Permissão: `android.permission.INTERNET`
- SHA-256: `458dbe5b293c5aeee0a2b3c6d2c911ab7ddd87627e3295db2b09d1892d25a911`
- Ícone: recurso vetorial substituto reconstruído em `app/src/main/res/drawable/ic_launcher.xml`.
- Site remoto testado: HTTP 200

## Assinatura e compatibilidade

O APK foi assinado com uma nova keystore criada durante a reconstrução. A chave original do APK `goplay-1.1.0.apk` não foi encontrada. Portanto, este arquivo não pode ser tratado como atualização garantida sobre a instalação antiga: o Android pode exigir a desinstalação do APK anterior antes da instalação deste.

A nova keystore deve ser preservada com segurança para futuras versões deste projeto. Ela não deve ser publicada no GitHub.

## O que foi testado

- Compilação Gradle `assembleRelease`: concluída.
- Package ID e versionCode: conferidos.
- Domínio remoto dentro do APK: conferido.
- Ausência da cópia local `assets/public`: conferida.
- Site remoto: resposta HTTP 200 conferida.
- Assinatura APK: conferida com `apksigner`.
Verifies
Verified using v1 scheme (JAR signing): false
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): false
Verified using v3.1 scheme (APK Signature Scheme v3.1): false
Verified using v4 scheme (APK Signature Scheme v4): false
Verified for SourceStamp: false
Number of signers: 1
Signer #1 certificate DN: CN=GO PLAY, OU=Gouveia Frontier, O=Gouveia Frontier, L=BR, ST=BR, C=BR
Signer #1 certificate SHA-256 digest: 165b6affb13365b1fbe04fae8b463cad7a403e6b5e3734e5264cce15bec6837a
Signer #1 certificate SHA-1 digest: cdf6edb327218694ba81c9496aaa1f7c88b738dd
Signer #1 certificate MD5 digest: 1a5a5fdab55240c81101aacca7bdc0f2
Signer #1 key algorithm: RSA
Signer #1 key size (bits): 2048
Signer #1 public key SHA-256 digest: 82f03d54e476deb6963f3fdb55a8bcdc1c961fa3ddee5782933a56e28e3d78e0
Signer #1 public key SHA-1 digest: f5cdb47c325550753d8aa26ab16809df6643cd9a
Signer #1 public key MD5 digest: e94bb49bde88ac6495528588408b7045
