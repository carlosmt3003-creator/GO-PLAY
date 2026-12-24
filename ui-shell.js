/* GO PLAY UI shell — navegação interna, tema e preferências visuais/sonoras. */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const STORAGE_THEME = 'goplay_theme_preference';
  const STORAGE_SCAN_AUDIO = 'goplay_scanner_audio_muted';

  function applyTheme(theme) {
    const safeTheme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = safeTheme;
    try { localStorage.setItem(STORAGE_THEME, safeTheme); } catch (_) {}
    const toggle = $('#themeToggle');
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(safeTheme === 'light'));
      const label = $('.theme-toggle-label', toggle);
      if (label) label.textContent = safeTheme === 'light' ? 'Modo claro' : 'Modo escuro';
      const icon = $('.theme-toggle-icon', toggle);
      if (icon) icon.textContent = safeTheme === 'light' ? '☀' : '☾';
    }
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = safeTheme === 'light' ? '#f4f7f5' : '#07110d';
  }

  function buildShell() {
    const main = $('main.container');
    const header = $('.header', main);
    if (!main || !header || $('#goplayMenuButton')) return;

    const menuButton = document.createElement('button');
    menuButton.type = 'button';
    menuButton.id = 'goplayMenuButton';
    menuButton.className = 'goplay-menu-button';
    menuButton.setAttribute('aria-label', 'Abrir menu');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.innerHTML = '<span></span><span></span><span></span>';
    header.prepend(menuButton);

    const drawer = document.createElement('div');
    drawer.className = 'goplay-drawer-backdrop';
    drawer.id = 'goplayDrawerBackdrop';
    drawer.hidden = true;
    drawer.innerHTML = `
      <aside class="goplay-drawer" role="dialog" aria-modal="true" aria-labelledby="goplayDrawerTitle">
        <div class="goplay-drawer__head"><div><span class="goplay-drawer__eyebrow">GO PLAY · NAVEGAÇÃO</span><h2 id="goplayDrawerTitle">Menu</h2></div><button type="button" class="goplay-icon-button" data-close-menu aria-label="Fechar menu">×</button></div>
        <nav class="goplay-drawer__nav" aria-label="Menu principal">
          <button type="button" class="goplay-nav-item is-current" data-view-target="dashboard"><span>⌂</span><span><strong>Painel Mega Sic</strong><small>Central de análises</small></span></button>
          <button type="button" class="goplay-nav-item" data-view-target="agents"><span>✧</span><span><strong>Agentes de IA</strong><small>Orion, Nova, Apollo e Ultran</small></span></button>
          <div class="goplay-nav-item goplay-nav-item--future" aria-disabled="true"><span>＋</span><span><strong>Próximo jogo</strong><small>Espaço reservado para expansão</small></span><em>EM BREVE</em></div>
        </nav>
        <section class="goplay-settings" aria-labelledby="goplaySettingsTitle">
          <div class="goplay-settings__title"><span>⚙</span><div><h3 id="goplaySettingsTitle">Preferências</h3><p>Personalize sua experiência</p></div></div>
          <button type="button" class="goplay-setting-row" id="themeToggle" aria-pressed="false"><span class="goplay-setting-icon theme-toggle-icon">☾</span><span class="theme-toggle-label">Modo escuro</span><span class="goplay-setting-value">Alternar</span></button>
          <div class="goplay-setting-row goplay-setting-row--static"><span class="goplay-setting-icon">♫</span><label for="scannerVolume">Volume dos scanners</label><output id="scannerVolumeValue" for="scannerVolume">70%</output></div>
          <input id="scannerVolume" class="goplay-volume" type="range" min="0" max="100" value="70" aria-label="Volume dos sons dos scanners">
          <label class="goplay-audio-check"><input id="scannerAudioToggle" type="checkbox" checked><span>Áudio dos scanners</span><small>Som de análise e conclusão</small></label>
          <div class="goplay-setting-note">O controle de som geral continua disponível no topo do painel.</div>
        </section>
        <div class="goplay-drawer__foot"><span class="goplay-live-dot"></span> GO PLAY <span>·</span> MEGA SIC BAC</div>
      </aside>
    `;
    document.body.append(drawer);

    const agentsPanel = $('#goplay-agents-panel', main);
    if (agentsPanel) {
      const view = document.createElement('section');
      view.id = 'agentsPageView';
      view.className = 'agents-page-view';
      view.innerHTML = `<div class="agents-page-top"><button type="button" class="agents-back-button" data-view-target="dashboard">← <span>Voltar ao painel</span></button><div><span>GO PLAY / MÓDULOS</span><strong>Central de agentes</strong></div><span class="agents-page-mark">✧</span></div>`;
      view.append(agentsPanel);
      main.append(view);
    }

    const notice = document.createElement('section');
    notice.className = 'goplay-notification-center';
    notice.id = 'goplayNotificationCenter';
    notice.setAttribute('aria-live', 'polite');
    notice.innerHTML = `<div class="goplay-notification-center__head"><div><span>GO PLAY · ALERTAS</span><h2>Central de notificações</h2></div><span class="goplay-notification-count" id="goplayNotificationCount">0</span></div><div class="goplay-notification-empty" id="goplayNotificationEmpty">As entradas encontradas pelos agentes aparecerão aqui.</div><div class="goplay-notification-list" id="goplayNotificationList"></div>`;
    const analysisGrid = $('.analysis-grid', main);
    if (analysisGrid) main.insertBefore(notice, analysisGrid);

    const closeMenu = () => {
      drawer.hidden = true;
      menuButton.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('goplay-menu-open');
    };
    const openMenu = () => {
      drawer.hidden = false;
      menuButton.setAttribute('aria-expanded', 'true');
      document.body.classList.add('goplay-menu-open');
      $('[data-close-menu]', drawer)?.focus();
    };
    menuButton.addEventListener('click', () => drawer.hidden ? openMenu() : closeMenu());
    drawer.addEventListener('click', event => {
      if (event.target === drawer || event.target.closest('[data-close-menu]')) closeMenu();
      const target = event.target.closest('[data-view-target]');
      if (!target) return;
      setView(target.dataset.viewTarget);
      closeMenu();
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });

    function setView(viewName) {
      const view = viewName === 'agents' ? 'agents' : 'dashboard';
      main.dataset.view = view;
      document.querySelectorAll('[data-view-target]').forEach(item => {
        if (item.classList.contains('goplay-nav-item')) item.classList.toggle('is-current', item.dataset.viewTarget === view);
      });
      if (view === 'agents') $('#agentsPageView')?.scrollIntoView({ block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
      document.dispatchEvent(new CustomEvent('goplay:viewchange', { detail: { view } }));
    }

    $('#themeToggle', drawer).addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
    const volume = $('#scannerVolume', drawer);
    const volumeValue = $('#scannerVolumeValue', drawer);
    try { volume.value = localStorage.getItem('goplay_scanner_volume') || '70'; } catch (_) {}
    const updateVolume = () => {
      const value = Number(volume.value);
      volumeValue.value = `${value}%`;
      try { localStorage.setItem('goplay_scanner_volume', String(value)); } catch (_) {}
      window.scannerSound?.setVolume(value / 100);
    };
    volume.addEventListener('input', updateVolume);
    updateVolume();
    const audioToggle = $('#scannerAudioToggle', drawer);
    try { audioToggle.checked = localStorage.getItem(STORAGE_SCAN_AUDIO) !== 'true'; } catch (_) {}
    audioToggle.addEventListener('change', () => {
      const muted = !audioToggle.checked;
      try { localStorage.setItem(STORAGE_SCAN_AUDIO, String(muted)); } catch (_) {}
      window.scannerSound?.setScannerMuted(muted);
    });
    applyTheme(document.documentElement.dataset.theme || 'dark');

    window.addEventListener('goplay:agent-entry', event => {
      const data = event.detail || {};
      const list = $('#goplayNotificationList');
      if (!list) return;
      const card = document.createElement('article');
      card.className = 'goplay-notification-item';
      const title = document.createElement('strong');
      title.textContent = `${data.agent || 'Agente'} encontrou uma entrada`;
      const detail = document.createElement('span');
      detail.textContent = `${data.entry || '—'} · ${data.percentage ?? '—'}% · ${data.progression || '—'}`;
      const time = document.createElement('time');
      time.dateTime = new Date().toISOString();
      time.textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      card.append(title, detail, time);
      list.prepend(card);
      while (list.children.length > 5) list.lastElementChild.remove();
      $('#goplayNotificationEmpty').hidden = true;
      $('#goplayNotificationCount').textContent = String(list.children.length);
    });
  }

  let storedTheme = 'dark';
  try { storedTheme = localStorage.getItem(STORAGE_THEME) || 'dark'; } catch (_) {}
  applyTheme(storedTheme);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildShell, { once: true });
  else buildShell();
})();
