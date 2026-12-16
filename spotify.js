/* Spotify mini-player: Authorization Code + PKCE (no client secret), Web API playback controls. */
(() => {
  'use strict';
  const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  const K_CID = 'bb.spotify.clientId', K_TOK = 'bb.spotify.token', K_VER = 'bb.spotify.verifier', K_STATE = 'bb.spotify.state';
  const API = 'https://api.spotify.com/v1';
  const redirectUri = () => location.origin + location.pathname;

  let toast = (m) => console.log(m);
  let player = null;          // last /me/player response
  let pollTimer = null, tickTimer = null;
  let lastFetch = 0;
  let message = null;         // {text, action}
  let busy = false;

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clientId = () => (localStorage.getItem(K_CID) || '').trim();
  const getTok = () => { try { return JSON.parse(localStorage.getItem(K_TOK) || 'null'); } catch (e) { return null; } };
  const setTok = (t) => (t ? localStorage.setItem(K_TOK, JSON.stringify(t)) : localStorage.removeItem(K_TOK));

  // ---------- PKCE helpers
  function randomString(len) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const bytes = crypto.getRandomValues(new Uint8Array(len));
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  }
  async function challengeFor(verifier) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function connect() {
    const cid = clientId();
    if (!cid) { openSettings(); toast('Paste your Spotify Client ID first'); return; }
    if (!window.isSecureContext || !crypto.subtle) {
      toast('Open the app at http://127.0.0.1:8777 to connect Spotify');
      return;
    }
    const verifier = randomString(64);
    const st = randomString(16);
    localStorage.setItem(K_VER, verifier);
    localStorage.setItem(K_STATE, st);
    const params = new URLSearchParams({
      response_type: 'code', client_id: cid, scope: SCOPES, redirect_uri: redirectUri(),
      code_challenge_method: 'S256', code_challenge: await challengeFor(verifier), state: st,
    });
    location.href = 'https://accounts.spotify.com/authorize?' + params.toString();
  }

  async function handleRedirect() {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return;
    const clean = () => history.replaceState(null, '', location.pathname);
    if (q.get('error')) { clean(); toast('Spotify sign-in was cancelled'); return; }
    if (q.get('state') !== localStorage.getItem(K_STATE)) { clean(); toast('Spotify sign-in failed (state mismatch). Try again.'); return; }
    const body = new URLSearchParams({
      grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri(),
      client_id: clientId(), code_verifier: localStorage.getItem(K_VER) || '',
    });
    clean();
    try {
      const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error_description || j.error || r.status);
      setTok({ access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
      localStorage.removeItem(K_VER); localStorage.removeItem(K_STATE);
      toast('Spotify connected 🎵');
    } catch (e) {
      toast('Spotify sign-in failed: ' + e.message);
    }
  }

  async function refresh() {
    const t = getTok();
    if (!t || !t.refresh) return null;
    const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: clientId() });
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (!r.ok) { setTok(null); return null; }
    const j = await r.json();
    const nt = { access: j.access_token, refresh: j.refresh_token || t.refresh, exp: Date.now() + (j.expires_in - 60) * 1000 };
    setTok(nt);
    return nt;
  }
  async function token() {
    let t = getTok();
    if (!t) return null;
    if (Date.now() > t.exp) t = await refresh();
    return t && t.access;
  }

  async function api(method, path, body, retried) {
    const access = await token();
    if (!access) { render(); throw Object.assign(new Error('not connected'), { status: 401 }); }
    const r = await fetch(API + path, {
      method, headers: Object.assign({ Authorization: 'Bearer ' + access }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401 && !retried) { await refresh(); return api(method, path, body, true); }
    if (r.status === 204 || r.status === 202) return null;
    const text = await r.text();
    let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) { j = null; }
    if (!r.ok) {
      const err = new Error((j && j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
      err.status = r.status; err.reason = j && j.error && j.error.reason;
      throw err;
    }
    return j;
  }

  // ---------- state & controls
  async function poll() {
    if (!getTok()) { render(); return; }
    try {
      const p = await api('GET', '/me/player?additional_types=episode');
      player = p;
      lastFetch = Date.now();
      message = p ? null : { text: 'Nothing is playing. Open Spotify on your phone or computer and press play, then control it from here.', action: 'wake' };
    } catch (e) {
      if (e.status === 401) { setTok(null); message = null; }
      else if (e.status === 429) { /* rate limited: just skip this poll */ }
      else message = { text: 'Couldn’t reach Spotify: ' + e.message };
    }
    render();
  }

  function explainError(e) {
    if (e.status === 403 || e.reason === 'PREMIUM_REQUIRED') return 'Spotify only allows remote play/pause/skip for Premium accounts.';
    if (e.status === 404 || e.reason === 'NO_ACTIVE_DEVICE') return 'No active Spotify device. Open Spotify somewhere and start a song first.';
    return 'Spotify said: ' + e.message;
  }

  async function control(kind) {
    if (busy) return;
    busy = true;
    try {
      if (kind === 'toggle') {
        if (!player) { await wake(); }
        else if (player.is_playing) { player.is_playing = false; render(); await api('PUT', '/me/player/pause'); }
        else { player.is_playing = true; render(); await api('PUT', '/me/player/play'); }
      } else if (kind === 'next') await api('POST', '/me/player/next');
      else if (kind === 'prev') await api('POST', '/me/player/previous');
    } catch (e) {
      toast(explainError(e), 3500);
    } finally {
      busy = false;
      setTimeout(poll, 450);
    }
  }

  // If nothing is active, try to resume on the first available device.
  async function wake() {
    try {
      const d = await api('GET', '/me/player/devices');
      const devs = (d && d.devices) || [];
      if (!devs.length) { toast('No Spotify devices found. Open the Spotify app first.', 3500); return; }
      const dev = devs.find((x) => x.is_active) || devs[0];
      await api('PUT', '/me/player', { device_ids: [dev.id], play: true });
      toast('Playing on ' + dev.name);
    } catch (e) { toast(explainError(e), 3500); }
    setTimeout(poll, 700);
  }

  let volTimer;
  function setVolume(v) {
    clearTimeout(volTimer);
    volTimer = setTimeout(async () => {
      try { await api('PUT', '/me/player/volume?volume_percent=' + v); } catch (e) { toast(explainError(e), 3000); }
    }, 250);
  }

  function disconnect() {
    setTok(null); player = null; message = null;
    render();
    toast('Spotify disconnected');
  }

  // ---------- UI
  const ICON = {
    logo: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.6.6 0 0 1-.9.2c-2.4-1.5-5.3-1.8-8.8-1a.6.6 0 1 1-.3-1.2c3.8-.9 7.1-.5 9.8 1.1.3.2.4.6.2.9zm1.2-2.7a.8.8 0 0 1-1 .3c-2.7-1.7-6.9-2.2-10.1-1.2a.8.8 0 1 1-.5-1.5c3.7-1.1 8.3-.6 11.4 1.4.4.2.5.7.2 1zm.1-2.8C14.7 9 9.4 8.8 6.3 9.7a.9.9 0 1 1-.5-1.8c3.5-1.1 9.4-.9 13.1 1.3a.9.9 0 0 1-1 1.7z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M6 6h2v12H6zm3.5 6 8.5 6V6z"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M16 6h2v12h-2zM6 18l8.5-6L6 6z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>',
    vol: '<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z"/></svg>',
  };

  function render() {
    const card = $('#spotify-card');
    if (!card) return;
    const head = (status) => `<div class="sp-head">${ICON.logo}<span>Music</span><span class="sp-status">${status || ''}</span></div>`;
    if (!getTok()) {
      const hasId = !!clientId();
      card.innerHTML = head('Spotify') + `<div class="sp-msg">Play, pause and skip your Spotify music without leaving the board.
        <div class="row gap"><button class="btn primary tiny" id="sp-connect">${hasId ? 'Connect Spotify' : 'Set up Spotify'}</button></div></div>`;
      $('#sp-connect').onclick = () => (hasId ? connect() : openSettings());
      return;
    }
    const item = player && player.item;
    const playing = player && player.is_playing;
    const art = item && ((item.album && item.album.images) || (item.images) || []);
    const img = art && art.length ? art[art.length > 1 ? 1 : 0].url : null;
    const title = item ? item.name : 'Nothing playing';
    const artist = item ? (item.artists ? item.artists.map((a) => a.name).join(', ') : (item.show && item.show.name) || '') : 'Start Spotify on any device';
    const device = player && player.device ? player.device.name : '';
    const vol = player && player.device && player.device.volume_percent != null ? player.device.volume_percent : 50;
    const prog = item ? Math.min(100, (progressMs() / item.duration_ms) * 100) : 0;
    card.innerHTML = head(device ? 'on ' + esc(device) : 'connected') + `
      <div class="sp-body">
        <div class="sp-art">${img ? `<img src="${esc(img)}" alt="">` : '♪'}</div>
        <div class="sp-info"><div class="sp-title" title="${esc(title)}">${esc(title)}</div><div class="sp-artist">${esc(artist)}</div>
          <div class="sp-progress"><i id="sp-prog" style="width:${prog}%"></i></div></div>
      </div>
      <div class="sp-controls">
        <button class="sp-btn" id="sp-prev" title="Previous" ${item ? '' : 'disabled'}>${ICON.prev}</button>
        <button class="sp-btn big" id="sp-toggle" title="${playing ? 'Pause' : 'Play'}">${playing ? ICON.pause : ICON.play}</button>
        <button class="sp-btn" id="sp-next" title="Skip" ${item ? '' : 'disabled'}>${ICON.next}</button>
        <label class="sp-vol" title="Volume">${ICON.vol}<input type="range" min="0" max="100" value="${vol}" id="sp-vol" ${player && player.device && player.device.supports_volume === false ? 'disabled' : ''}></label>
      </div>
      ${message ? `<div class="sp-msg small" style="margin-top:8px">${esc(message.text)}</div>` : ''}`;
    $('#sp-prev').onclick = () => control('prev');
    $('#sp-next').onclick = () => control('next');
    $('#sp-toggle').onclick = () => control('toggle');
    $('#sp-vol').oninput = (e) => setVolume(e.target.value);
  }
  function progressMs() {
    if (!player || !player.item) return 0;
    return (player.progress_ms || 0) + (player.is_playing ? Date.now() - lastFetch : 0);
  }
  function tick() {
    const el = document.getElementById('sp-prog');
    if (el && player && player.item) el.style.width = Math.min(100, (progressMs() / player.item.duration_ms) * 100) + '%';
    if (player && player.item && player.is_playing && progressMs() > player.item.duration_ms + 800 && Date.now() - lastFetch > 1500) poll();
  }

  function openSettings() { document.getElementById('settings-btn').click(); setTimeout(() => $('#set-clientid') && $('#set-clientid').focus(), 50); }

  function fillSettings() {
    $('#redirect-uri').textContent = redirectUri();
    $('#set-clientid').value = clientId();
    $('#spotify-disconnect').disabled = !getTok();
    $('#spotify-connect').textContent = getTok() ? 'Reconnect Spotify' : 'Connect Spotify';
  }

  function init(opts) {
    if (opts && opts.toast) toast = opts.toast;
    $('#set-clientid').addEventListener('change', (e) => localStorage.setItem(K_CID, e.target.value.trim()));
    $('#spotify-connect').addEventListener('click', () => { localStorage.setItem(K_CID, $('#set-clientid').value.trim()); connect(); });
    $('#spotify-disconnect').addEventListener('click', () => { disconnect(); fillSettings(); });
    $('#copy-redirect').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(redirectUri()); toast('Redirect URI copied'); } catch (e) { toast('Select the text and copy it'); }
    });
    handleRedirect().then(() => {
      render();
      poll();
      pollTimer = setInterval(() => { if (!document.hidden) poll(); }, 5000);
      tickTimer = setInterval(tick, 1000);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  }

  window.BBSpotify = { init, fillSettings, connect, disconnect };
})();
