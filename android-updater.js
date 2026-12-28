(() => {
  "use strict";

  // Dentro do APK: esconde download, atualização e notificações do navegador.
  const ua = navigator.userAgent;
  const dentroDoApp = /GoPlayApp/.test(ua) ||
    (/; wv\)/.test(ua) && !/FBAN|FBAV|Instagram/.test(ua));
  if (dentroDoApp) {
    const style = document.createElement("style");
    style.textContent = "#goplayAppButton,#installAppButton,.goplay-app-download," +
      "#androidUpdateDialog,#androidUpdateNotice,.notification-area{display:none!important}";
    document.head.appendChild(style);
    return;
  }
  const MANIFEST_URL = "https://gouveiafrontier.com.br/android-update.json";
  const FALLBACK_APK_URL = "https://gouveiafrontier.com.br/downloads/goplay-1.2.1-lifecycle.apk";
  const APP_ID = "br.com.gouveiafrontier.goplay";
  const button = document.getElementById("installAppButton") || document.getElementById("goplayAppButton");
  if (!button) return;

  const labels = { download: "BAIXAR APLICATIVO", current: "APLICATIVO ATUALIZADO", update: "ATUALIZAR APLICATIVO", checking: "VERIFICANDO VERSÃO…" };
  const native = Boolean(window.Capacitor?.isNativePlatform?.());
  let updater = null;
  let manifest = null;
  let installedCode = 0;
  let busy = false;
  const modal = document.getElementById("androidUpdateDialog");
  const statusLine = document.getElementById("androidUpdateStatus");
  const progress = document.getElementById("androidUpdateProgress");
  const progressBar = document.getElementById("androidUpdateProgressBar");
  const closeButton = document.getElementById("androidUpdateClose");
  const actionButton = document.getElementById("androidUpdateAction");

  function setButton(state) {
    button.dataset.appState = state;
    const label = labels[state] || labels.download;
    const text = button.querySelector("[data-app-label]");
    if (text) text.textContent = label;
    else button.textContent = label;
    button.setAttribute("aria-label", label);
    button.disabled = state === "checking";
  }
  function showUpdateNotice(data) {
    if (!native || document.getElementById("androidUpdateNotice")) return;
    const notice = document.createElement("aside");
    notice.id = "androidUpdateNotice";
    notice.className = "android-update-notice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    const copy = document.createElement("span");
    copy.innerHTML = `<strong>NOVA VERSÃO DISPONÍVEL</strong><small>GO PLAY ${escapeHtml(data.versionName)} está pronto para atualizar.</small>`;
    const open = document.createElement("button");
    open.type = "button";
    open.textContent = "VER";
    open.addEventListener("click", () => button.click());
    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "android-update-notice__close";
    dismiss.setAttribute("aria-label", "Dispensar aviso de atualização");
    dismiss.textContent = "×";
    dismiss.addEventListener("click", () => notice.remove());
    notice.append(copy, open, dismiss);
    document.body.append(notice);
  }
  function showDialog() { if (modal) { modal.hidden = false; modal.setAttribute("aria-hidden", "false"); } }
  function hideDialog() { if (modal) { modal.hidden = true; modal.setAttribute("aria-hidden", "true"); } }
  function say(message) { if (statusLine) statusLine.textContent = message; }
  function updateProgress(value) {
    const amount = Math.max(0, Math.min(100, Number(value) || 0));
    if (progress) { progress.hidden = false; progress.setAttribute("aria-valuenow", String(amount)); }
    if (progressBar) progressBar.style.width = `${amount}%`;
  }
  function escapeHtml(value) { const node = document.createElement("span"); node.textContent = String(value ?? ""); return node.innerHTML; }
  function showManifestDetails() {
    const version = document.getElementById("androidUpdateVersion");
    const notes = document.getElementById("androidUpdateNotes");
    if (version) version.textContent = `Versão ${manifest.versionName}`;
    if (notes) notes.innerHTML = (Array.isArray(manifest.notes) ? manifest.notes : [manifest.notes]).filter(Boolean).map(item => `<li>${escapeHtml(item)}</li>`).join("");
  }
  async function check() {
    if (native) {
      try {
        updater ||= window.Capacitor.registerPlugin("GoPlayUpdater");
        const data = await updater.checkForUpdate();
        manifest = data;
        installedCode = Number(data.installedVersionCode) || 0;
        const hasUpdate = Number(data.versionCode) > installedCode;
        setButton(hasUpdate ? "update" : "current");
        if (hasUpdate) showUpdateNotice(data);
        return;
      } catch (error) {
        console.warn("GoPlay updater: verificação nativa indisponível", error);
        setButton("current");
        return;
      }
    }
    try {
      const url = new URL(MANIFEST_URL);
      url.searchParams.set("_", String(Date.now()));
      const response = await fetch(url, { cache: "no-store", mode: "cors" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      manifest = await response.json();
      setButton("download");
    } catch (error) {
      // O site continua utilizável caso o manifesto ainda não esteja publicado.
      console.debug("Manifesto Android ainda não publicado ou indisponível.", error);
      setButton("download");
    }
  }
  async function beginNativeDownload() {
    if (!manifest || Number(manifest.versionCode) <= installedCode) return;
    busy = true;
    actionButton.disabled = true;
    say(`Baixando GoPlay ${manifest.versionName}…`);
    updateProgress(0);
    showDialog();
    try {
      const result = await updater.downloadApk();
      if (result?.state !== "downloading") throw new Error("O download não foi iniciado.");
    } catch (error) {
      say(error?.message || "Não foi possível iniciar o download. Verifique sua conexão e tente novamente.");
      actionButton.disabled = false;
      busy = false;
    }
  }
  async function install() {
    try {
      const result = await updater.installDownloaded();
      if (result?.state === "permission_required") say("Permita a instalação deste app nas configurações do Android e toque em instalar novamente.");
      else say("Instalador do Android aberto. Confirme a atualização para concluir.");
    } catch (error) { say(error?.message || "Não foi possível abrir o instalador do Android."); }
  }
  button.addEventListener("click", async () => {
    if (button.dataset.appState === "checking") return;
    if (!native) {
      const url = FALLBACK_APK_URL;
      window.location.href = url;
      return;
    }
    if (button.dataset.appState === "current") {
      showDialog();
      say(`Você está usando a versão ${manifest?.installedVersionName || "instalada"}, a mais recente disponível.`);
      if (actionButton) actionButton.hidden = true;
      return;
    }
    if (busy) return;
    showManifestDetails();
    if (actionButton) { actionButton.hidden = false; actionButton.textContent = "BAIXAR ATUALIZAÇÃO"; actionButton.onclick = beginNativeDownload; }
    say(`Nova versão ${manifest?.versionName || "disponível"}. Toque para baixar com segurança.`);
    showDialog();
  });
  closeButton?.addEventListener("click", hideDialog);
  modal?.addEventListener("click", event => { if (event.target === modal) hideDialog(); });
  if (native) {
    window.Capacitor?.registerPlugin && (updater = window.Capacitor.registerPlugin("GoPlayUpdater"));
    updater?.addListener?.("downloadProgress", data => {
      updateProgress(data.progress);
      if (data.state === "downloading") say(`Baixando atualização… ${data.progress || 0}%`);
      if (data.state === "error") { say(data.message || "Falha no download."); actionButton.disabled = false; busy = false; }
    });
    updater?.addListener?.("downloadComplete", data => {
      updateProgress(100); say(`GoPlay ${data.versionName || ""} baixado e validado. Abra o instalador para concluir.`);
      actionButton.textContent = "INSTALAR ATUALIZAÇÃO"; actionButton.disabled = false; actionButton.onclick = install; busy = false;
    });
    window.addEventListener("focus", () => updater?.getDownloadStatus?.().then(data => {
      if (data.state === "verified") { updateProgress(100); say("Download concluído e verificado. Confirme a instalação do Android."); actionButton.hidden = false; actionButton.textContent = "INSTALAR ATUALIZAÇÃO"; actionButton.onclick = install; }
    }).catch(() => {}));
  }
  setButton("checking");
  check();
  window.setInterval(check, 5 * 60 * 1000);
})();
