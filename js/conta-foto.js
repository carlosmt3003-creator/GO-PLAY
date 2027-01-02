(() => {
  "use strict";

  const card = document.querySelector(".account-card");
  const auth = window.GOPlayAuth;
  if (!card || !auth?.client) return;

  const bucketName = "goplay-avatars";
  const maxSourceBytes = 15 * 1024 * 1024;
  const maxSourcePixels = 30_000_000;
  const signedUrlSeconds = 60 * 60;
  const box = document.createElement("div");
  box.className = "gp-foto";
  box.innerHTML = '<div class="gp-avatar" aria-label="Foto de perfil">GP</div><label class="account-button">Alterar foto<input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Escolher foto de perfil"></label><button type="button" class="account-button is-quiet">Remover</button><p role="status" aria-live="polite">Adicione uma foto: ela ficará vinculada à sua conta e disponível em outros dispositivos.</p>';

  const identity = card.querySelector(".account-identity");
  if (identity) identity.before(box);
  else card.append(box);

  const avatar = box.querySelector(".gp-avatar");
  const input = box.querySelector('input[type="file"]');
  const removeButton = box.querySelector("button");
  const msg = box.querySelector("p");
  let currentUserId = null;
  let currentAvatarPath = null;
  let operationId = 0;
  let renderId = 0;
  let isBusy = false;

  const isOwnedAvatarPath = (path, userId) => typeof path === "string"
    && path.startsWith(`${userId}/avatar-`)
    && /^avatar-[A-Za-z0-9-]+\.jpg$/.test(path.split("/")[1] || "")
    && path.split("/").length === 2;

  function showPlaceholder() {
    avatar.replaceChildren(document.createTextNode("GP"));
  }

  function updateControls() {
    input.disabled = isBusy || !currentUserId;
    removeButton.disabled = isBusy || !currentUserId || !currentAvatarPath;
    box.classList.toggle("is-busy", isBusy);
  }

  function setBusy(busy) {
    isBusy = Boolean(busy);
    updateControls();
  }

  function setAccountState(state) {
    const userId = typeof state?.userId === "string" && state.userId ? state.userId : null;
    if (userId !== currentUserId) {
      operationId += 1;
      isBusy = false;
    }
    currentUserId = userId;
    currentAvatarPath = typeof state?.avatarPath === "string" ? state.avatarPath : null;
    updateControls();

    if (!currentUserId) {
      renderId += 1;
      showPlaceholder();
      msg.textContent = "Entre na sua conta para adicionar uma foto de perfil.";
      return;
    }
    void renderAvatar(currentUserId, currentAvatarPath);
  }

  async function renderAvatar(userId, path) {
    const thisRender = ++renderId;
    showPlaceholder();
    if (!path) {
      msg.textContent = "Adicione uma foto: ela ficará vinculada à sua conta e disponível em outros dispositivos.";
      return;
    }
    if (!isOwnedAvatarPath(path, userId)) {
      msg.textContent = "Não foi possível validar o caminho da foto salva na conta.";
      return;
    }

    msg.textContent = "Carregando sua foto de perfil…";
    let result;
    try {
      result = await auth.client.storage.from(bucketName).createSignedUrl(path, signedUrlSeconds);
    } catch (_) {
      result = { data: null, error: true };
    }
    if (thisRender !== renderId || userId !== currentUserId) return;
    if (result.error || !result.data?.signedUrl) {
      msg.textContent = "A foto continua salva na sua conta, mas não foi possível carregá-la agora. Verifique a conexão e atualize a página.";
      return;
    }

    const image = document.createElement("img");
    image.alt = "Foto de perfil";
    image.onload = () => {
      if (thisRender !== renderId || userId !== currentUserId) return;
      avatar.replaceChildren(image);
      msg.textContent = "Foto salva na sua conta e disponível em outros dispositivos.";
    };
    image.onerror = () => {
      if (thisRender !== renderId || userId !== currentUserId) return;
      showPlaceholder();
      msg.textContent = "A foto está vinculada à conta, mas não pôde ser exibida. Verifique a conexão e atualize a página.";
    };
    image.src = result.data.signedUrl;
  }

  function decodeImage(file) {
    if (typeof window.createImageBitmap === "function") return window.createImageBitmap(file);
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("image-decode-failed"));
      };
      image.src = objectUrl;
    });
  }

  async function prepareImage(file) {
    const source = await decodeImage(file);
    try {
      const width = source.width || source.naturalWidth;
      const height = source.height || source.naturalHeight;
      if (!width || !height || width * height > maxSourcePixels) throw new Error("image-dimensions-invalid");
      const scale = Math.min(1, 400 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new Error("canvas-unavailable");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("image-encode-failed")), "image/jpeg", 0.86);
      });
    } finally {
      if (typeof source.close === "function") source.close();
    }
  }

  function newFileToken() {
    return window.crypto?.randomUUID?.()
      || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }

  async function removeStoredFile(path) {
    if (!path) return null;
    try {
      const { error } = await auth.client.storage.from(bucketName).remove([path]);
      return error || null;
    } catch (error) {
      return error;
    }
  }

  input.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const userId = currentUserId;
    if (!userId) {
      msg.textContent = "Entre na sua conta para salvar uma foto de perfil.";
      input.value = "";
      return;
    }
    if (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      msg.textContent = "Escolha uma imagem JPG, PNG ou WebP.";
      input.value = "";
      return;
    }
    if (file.size > maxSourceBytes) {
      msg.textContent = "A imagem original precisa ter até 15 MB.";
      input.value = "";
      return;
    }

    const thisOperation = ++operationId;
    const previousPath = currentAvatarPath;
    setBusy(true);
    msg.textContent = "Preparando a foto para envio…";
    let newPath = null;
    try {
      const blob = await prepareImage(file);
      if (thisOperation !== operationId || userId !== currentUserId) return;
      if (blob.size > 2 * 1024 * 1024) throw new Error("image-too-large");

      newPath = `${userId}/avatar-${newFileToken()}.jpg`;
      msg.textContent = "Enviando a foto para sua conta…";
      const { error: uploadError } = await auth.client.storage.from(bucketName).upload(newPath, blob, {
        cacheControl: "3600",
        contentType: "image/jpeg",
        upsert: false
      });
      if (uploadError) throw uploadError;
      if (thisOperation !== operationId || userId !== currentUserId) {
        await removeStoredFile(newPath);
        return;
      }

      const { data, error: profileError } = await auth.client.from("perfil")
        .update({ avatar_path: newPath })
        .eq("user_id", userId)
        .select("avatar_path")
        .maybeSingle();
      if (profileError || !data) {
        await removeStoredFile(newPath);
        newPath = null;
        throw profileError || new Error("profile-update-failed");
      }

      currentAvatarPath = data.avatar_path;
      window.GOPlayAccountSnapshot = { userId, avatarPath: currentAvatarPath };
      window.dispatchEvent(new CustomEvent("goplay:avatar-path-updated", {
        detail: { userId, avatarPath: currentAvatarPath }
      }));
      await renderAvatar(userId, currentAvatarPath);
      if (previousPath && previousPath !== currentAvatarPath && isOwnedAvatarPath(previousPath, userId)) {
        const cleanupError = await removeStoredFile(previousPath);
        if (cleanupError && thisOperation === operationId) {
          msg.textContent = "Foto salva na sua conta; a imagem anterior não pôde ser apagada agora.";
        }
      }
    } catch (_) {
      if (newPath && thisOperation === operationId && currentAvatarPath !== newPath) await removeStoredFile(newPath);
      if (thisOperation === operationId) {
        msg.textContent = "Não foi possível salvar a foto. Verifique a conexão e tente novamente com uma imagem menor.";
      }
    } finally {
      if (thisOperation === operationId) setBusy(false);
      input.value = "";
    }
  });

  removeButton.addEventListener("click", async () => {
    const userId = currentUserId;
    const oldPath = currentAvatarPath;
    if (!userId || !oldPath || !isOwnedAvatarPath(oldPath, userId)) return;

    const thisOperation = ++operationId;
    setBusy(true);
    msg.textContent = "Removendo a foto da sua conta…";
    try {
      const { data, error } = await auth.client.from("perfil")
        .update({ avatar_path: null })
        .eq("user_id", userId)
        .select("avatar_path")
        .maybeSingle();
      if (error || !data) throw error || new Error("profile-update-failed");
      currentAvatarPath = null;
      window.GOPlayAccountSnapshot = { userId, avatarPath: null };
      window.dispatchEvent(new CustomEvent("goplay:avatar-path-updated", {
        detail: { userId, avatarPath: null }
      }));
      showPlaceholder();
      const cleanupError = await removeStoredFile(oldPath);
      if (cleanupError && thisOperation === operationId) {
        msg.textContent = "A foto foi removida do perfil, mas não conseguimos apagar o arquivo antigo do armazenamento.";
      } else if (thisOperation === operationId) {
        msg.textContent = "Foto removida da sua conta.";
      }
    } catch (_) {
      if (thisOperation === operationId) msg.textContent = "Não foi possível remover a foto. Verifique a conexão e tente novamente.";
    } finally {
      if (thisOperation === operationId) setBusy(false);
    }
  });

  window.addEventListener("goplay:account-ready", event => setAccountState(event.detail));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && currentUserId && currentAvatarPath) void renderAvatar(currentUserId, currentAvatarPath);
  });

  setAccountState(window.GOPlayAccountSnapshot || null);
})();
