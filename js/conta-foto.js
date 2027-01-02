(() => {
  const card = document.querySelector('.account-card');
  if (!card) return;
  const box = document.createElement('div');
  box.className = 'gp-foto';
  box.innerHTML = '<div class="gp-avatar">GP</div><label class="account-button">Alterar foto<input type="file" accept="image/jpeg,image/png,image/webp"></label><button type="button" class="account-button is-quiet">Remover</button><p role="status">A foto fica salva só neste navegador.</p>';
  const identity = card.querySelector('.account-identity');
  if (identity) identity.before(box); else card.append(box);
  const avatar = box.querySelector('.gp-avatar'), msg = box.querySelector('p');
  const key = () => {
    const mail = [...card.querySelectorAll('.account-identity strong')].map(e => e.textContent.trim()).find(t => t.includes('@'));
    return `goplay:${mail || 'local'}:avatar`;
  };
  const paint = () => {
    let data = null;
    try { data = localStorage.getItem(key()); } catch {}
    avatar.style.backgroundImage = data ? `url(${data})` : '';
    avatar.textContent = data ? '' : 'GP';
  };
  box.querySelector('input').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      const s = Math.min(1, 400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = img.width * s; c.height = img.height * s;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      localStorage.setItem(key(), c.toDataURL('image/jpeg', .85));
      paint();
      msg.textContent = 'Foto salva neste navegador.';
    } catch { msg.textContent = 'Não foi possível salvar. Tente um JPG ou PNG menor.'; }
    e.target.value = '';
  };
  box.querySelector('button').onclick = () => { try { localStorage.removeItem(key()); } catch {} paint(); };
  if (identity) new MutationObserver(paint).observe(identity, { subtree: true, childList: true, characterData: true });
  paint();
})();
