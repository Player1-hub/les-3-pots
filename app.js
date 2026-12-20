/* Les 3 pots — interface */
(function () {
  'use strict';
  var P = window.Pots, KEY = 'les3pots.v1';
  var AVATARS = ['🦊', '🐻', '🐼', '🦁', '🐰', '🐸', '🦄', '🐯', '🐨', '🐵', '🐧', '🐶'];
  var COLORS = { save: 'var(--save)', spend: 'var(--spend)', give: 'var(--give)', unalloc: 'var(--un)' };
  var REASONS_SPEND = ['toy', 'watch', 'book', 'outing', 'other'];
  var PEOPLE_SPEND = ['me', 'other'];
  var PEOPLE_GIVE = ['friend', 'grandpa', 'grandma', 'dad', 'mum', 'charity', 'other'];
  var REASONS_GIVE = ['gift', 'charity', 'other'];
  var REASON_ICON = { toy: '🧸', candy: '🍬', watch: '⌚', book: '📚', gift: '🎁', outing: '🎡', charity: '🤝', other: '✨' };
  var H_ICON = { allowance: '💶', skipped: '⏸️', interest: '💧', split: '🫙', move: '↔️', request: '🙋', gave: '💝', bought: '🛍️', refused: '✋', credit: '➕', debit: '➖', reset: '🛠️', chores: '🧹', task: '✅', badge: '🏅' };

  // ---------- Stockage ----------
  var memoryOnly = false;
  var PREVIEW = /claudeusercontent\.com$|claude\.ai$/.test(location.hostname) && typeof window.makeDemo === 'function';
  function load() {
    if (PREVIEW) { memoryOnly = true; var d = window.makeDemo(); d.lang = 'fr'; return d; }
    try { var raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); }
    catch (e) { memoryOnly = true; }
    return P.newState();
  }
  var S = load();
  function store() {
    if (memoryOnly) return;
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { memoryOnly = true; }
  }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}

  // ---------- Langue ----------
  function L() { return I18N[S.lang] || I18N[guessLang()]; }
  function guessLang() {
    var n = (navigator.language || 'fr').slice(0, 2);
    return I18N[n] ? n : 'fr';
  }
  function t(key, vars) {
    var parts = key.split('.'), v = L();
    for (var i = 0; i < parts.length; i++) v = v == null ? null : v[parts[i]];
    if (v == null) { v = I18N.fr; for (var j = 0; j < parts.length; j++) v = v == null ? null : v[parts[j]]; }
    if (v == null) return key;
    if (vars) v = String(v).replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ''; });
    return v;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function money(c) {
    return new Intl.NumberFormat(L().locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(c / 100);
  }
  function parseMoney(s) {
    s = String(s || '').replace(/\s|€/g, '').replace(',', '.');
    var n = parseFloat(s);
    return isFinite(n) ? Math.round(n * 100) : NaN;
  }
  function dateLabel(ts) {
    var d = new Date(ts), now = new Date();
    var a = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    var b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (a === b) return t('today');
    if (b - a === P.DAY) return t('yesterday');
    return d.toLocaleDateString(L().locale, { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  function timeLabel(ts) { return new Date(ts).toLocaleTimeString(L().locale, { hour: '2-digit', minute: '2-digit' }); }
  function potName(p) { return t(p); }

  // ---------- État de l'écran ----------
  var ui = { screen: null, kid: null, tab: 'pots', ptab: 'kids', pkid: null, pin: '', pinErr: '', setup: {}, showAllHist: false };
  function kidById(id) { return S.kids.find(function (k) { return k.id === id; }); }
  function now() { return Date.now(); }

  function startScreen() {
    if (!S.lang) return 'lang';
    if (!S.parent) return 'pcode';
    if (!S.kids.length) return 'firstkid';
    return 'home';
  }

  // ---------- Rendu ----------
  var $app = document.getElementById('app');
  var $modal = document.getElementById('modal'), $sheet = document.getElementById('sheet');

  function render() {
    document.documentElement.lang = S.lang || guessLang();
    document.title = t('appName');
    var s = ui.screen, html = '';
    if (s === 'lang') html = vLang();
    else if (s === 'pcode' || s === 'pcode2') html = vPinScreen(s === 'pcode' ? t('setupParent') : t('confirmCode'), t('setupParentHint'), 6, true);
    else if (s === 'recovery') html = vRecovery();
    else if (s === 'firstkid') html = vKidForm(null, true);
    else if (s === 'home') html = vHome();
    else if (s === 'kidpin') { var k = kidById(ui.kid); html = vPinScreen(k.avatar + ' ' + esc(k.name), t('enterCode'), 4, false); }
    else if (s === 'ppin') html = vPinScreen('🔒 ' + t('parentSpace'), t('enterCode'), 6, false, true);
    else if (s === 'recover') html = vRecover();
    else if (s === 'kid') html = vKid();
    else if (s === 'parent') html = vParent();
    if (PREVIEW) html = '<div class="card" style="background:#ede9fe;border-color:#c4b5fd;font-size:15px">Aperçu de démonstration, avec des exemples. Codes : parent 1234, Léo 1111, Emma 2222. Rien n’est enregistré ici.</div>' + html;
    else if (memoryOnly) html = '<div class="card danger">' + esc(t('storageWarn')) + '</div>' + html;
    $app.innerHTML = html;
  }

  function go(screen) { ui.screen = screen; ui.pin = ''; ui.pinErr = ''; closeModal(); render(); window.scrollTo(0, 0); }

  // --- Langue ---
  function vLang() {
    var h = '<h1 class="center">🫙🫙🫙</h1><h2 class="center">' + esc(t('chooseLang')) + '</h2><div class="profiles">';
    Object.keys(I18N).forEach(function (code) {
      h += '<button class="profile" data-act="setlang" data-v="' + code + '">' + esc(I18N[code].langName) + '</button>';
    });
    return h + '</div>';
  }

  // --- Clavier ---
  function vPinScreen(title, hint, max, withOk, withForgot) {
    var dots = '';
    var n = Math.max(withOk ? Math.max(ui.pin.length, 4) : max, ui.pin.length);
    if (!withOk && max === 6) n = Math.max(4, ui.pin.length);
    for (var i = 0; i < n; i++) dots += '<i class="' + (i < ui.pin.length ? 'on' : '') + '"></i>';
    var keys = '';
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (d) { keys += '<button data-act="key" data-v="' + d + '">' + d + '</button>'; });
    keys += (withOk ? '<button data-act="pinok" style="font-size:22px">OK</button>' : '<button data-act="pinback" style="font-size:20px">' + esc(t('back')) + '</button>');
    keys += '<button data-act="key" data-v="0">0</button><button data-act="del">⌫</button>';
    var showBack = ui.screen === 'kidpin' || ui.screen === 'ppin';
    return '<div class="pin">' + (showBack || !withOk ? '' : '') +
      '<h2>' + title + '</h2><p class="soft">' + esc(hint) + '</p>' +
      '<div class="dots' + (ui.pinErr ? ' shake' : '') + '">' + dots + '</div>' +
      '<div class="err">' + esc(ui.pinErr) + '</div>' +
      '<div class="keys">' + keys + '</div>' +
      (withForgot ? '<p><button class="ghost" data-act="forgot" style="margin-top:18px">' + esc(t('forgot')) + '</button></p>' : '') +
      '</div>';
  }

  function onKey(d) {
    var s = ui.screen;
    var max = s === 'kidpin' ? 4 : 6;
    if (ui.pin.length >= max) return;
    ui.pin += d; ui.pinErr = '';
    if (s === 'kidpin' && ui.pin.length === 4) {
      var k = kidById(ui.kid);
      if (P.hash(ui.pin) === k.pin) { enterKid(k); return; }
      ui.pin = ''; ui.pinErr = t('wrongCode');
    } else if (s === 'ppin' && ui.pin.length >= 4) {
      if (P.hash(ui.pin) === S.parent.pin) { ui.ptab = 'kids'; ui.pkid = ui.pkid || (S.kids[0] && S.kids[0].id); go('parent'); return; }
      if (ui.pin.length === 6) { ui.pin = ''; ui.pinErr = t('wrongCode'); }
    }
    render();
  }
  function onPinOk() {
    if (ui.pin.length < 4) return;
    if (ui.screen === 'pcode') { ui.setup.pin = ui.pin; go('pcode2'); }
    else if (ui.screen === 'pcode2') {
      if (ui.pin !== ui.setup.pin) { ui.pin = ''; ui.pinErr = t('codesDiffer'); ui.screen = 'pcode'; render(); return; }
      ui.setup.recovery = P.makeRecovery();
      go('recovery');
    }
  }

  function vRecovery() {
    return '<div class="pin" style="max-width:460px"><h2>' + esc(t('recoveryTitle')) + '</h2>' +
      '<div class="code">' + esc(ui.setup.recovery) + '</div><p>' + esc(t('recoveryHint')) + '</p>' +
      '<p><button class="big pri" data-act="recoveryok">' + esc(t('recoveryOk')) + '</button></p></div>';
  }

  function vRecover() {
    return '<div class="pin" style="max-width:420px"><h2>' + esc(t('forgot')) + '</h2>' +
      '<label class="field"><span>' + esc(t('enterRecovery')) + '</span><input id="rc" autocapitalize="characters" autocomplete="off" placeholder="XXXX-XXXX"></label>' +
      '<label class="field"><span>' + esc(t('newParentCode')) + '</span><input id="np" inputmode="numeric" pattern="[0-9]*" maxlength="6" type="password"></label>' +
      '<div class="err" id="rcerr"></div>' +
      '<div class="row"><button class="ghost" data-act="home">' + esc(t('back')) + '</button><button class="pri grow" data-act="dorecover">' + esc(t('ok')) + '</button></div></div>';
  }

  // --- Formulaire enfant ---
  function vKidForm(k, first) {
    var av = (k && k.avatar) || ui.setup.avatar || AVATARS[S.kids.length % AVATARS.length];
    ui.setup.avatar = av;
    var picks = AVATARS.map(function (a) { return '<button data-act="avatar" data-v="' + a + '" class="' + (a === av ? 'on' : '') + '">' + a + '</button>'; }).join('');
    return (first ? '<h1>' + esc(t('welcome')) + '</h1>' : '') +
      '<div class="card" style="max-width:560px;margin:12px auto"><h2>' + esc(k ? t('pEditKid') : t('addKid')) + '</h2>' +
      '<label class="field"><span>' + esc(t('kidName')) + '</span><input id="kname" maxlength="20" value="' + esc(k ? k.name : '') + '"></label>' +
      '<label class="field"><span>' + esc(t('kidBirth')) + '</span><input id="kbirth" type="date" value="' + esc(k ? k.birth : '') + '"></label>' +
      '<label class="field"><span>' + esc(k ? t('pKidCodeNew') : t('kidCode')) + '</span><input id="kpin" inputmode="numeric" pattern="[0-9]*" maxlength="4" type="password" autocomplete="off"></label>' +
      '<div class="field"><span>' + esc(t('kidAvatar')) + '</span><div class="pick avatars">' + picks + '</div></div>' +
      '<div class="err" id="kerr"></div>' +
      '<div class="row">' + (first ? '' : '<button class="ghost" data-act="closekidform">' + esc(t('cancel')) + '</button>') +
      '<button class="pri grow big" data-act="savekid" data-v="' + (k ? k.id : '') + '">' + esc(t('ok')) + '</button></div></div>';
  }
  function saveKidForm(id) {
    var name = document.getElementById('kname').value.trim();
    var birth = document.getElementById('kbirth').value;
    var pin = document.getElementById('kpin').value.trim();
    var err = document.getElementById('kerr');
    if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || (!id && !/^\d{4}$/.test(pin)) || (id && pin && !/^\d{4}$/.test(pin))) {
      err.textContent = '⚠️ ' + t('kidName') + ' · ' + t('kidBirth') + ' · ' + t('kidCode'); return;
    }
    if (id) {
      var k = kidById(id);
      P.tick(S, k, now());
      k.name = name; k.birth = birth; k.avatar = ui.setup.avatar; if (pin) k.pin = P.hash(pin);
    } else {
      var nk = P.newKid(name, birth, pin, ui.setup.avatar, now());
      S.kids.push(nk); ui.pkid = nk.id;
    }
    ui.setup.avatar = null;
    store();
    if (ui.screen === 'firstkid') go('home'); else { closeModal(); render(); toast(t('sSaved')); }
  }

  // --- Accueil ---
  function vHome() {
    var h = '<div class="top"><div class="title">🫙 ' + esc(t('appName')) + '</div><button class="ghost" data-act="toparent">🔒 ' + esc(t('parentSpace')) + '</button></div>' +
      '<h1 class="center" style="margin-top:24px">' + esc(t('whoAreYou')) + '</h1><div class="profiles">';
    S.kids.forEach(function (k) {
      var badge = k.unalloc > 0 ? '<div class="tag" style="background:var(--un)">' + esc(t('toSplit', { x: money(k.unalloc) })) + '</div>' : '';
      h += '<button class="profile" data-act="pickkid" data-v="' + k.id + '"><span class="avatar">' + k.avatar + '</span>' + esc(k.name) + '<br>' + badge + '</button>';
    });
    return h + '</div><p class="center soft" style="margin-top:30px;font-size:14px">' + esc(t('sInstall')) + '</p>';
  }

  // --- Écran enfant ---
  function jarSVG(k, pot) {
    var v = P.potValue(k, pot);
    var blueShare = pot === 'save' && v ? k.pots.save.blue / v : 0;
    var coins = Math.min(36, Math.ceil(v / 100));
    var nBlue = Math.round(coins * blueShare);
    var col = { save: '#2f9e5b', spend: '#f08a24', give: '#e2487a' }[pot];
    var out = '<svg viewBox="0 0 120 140" aria-hidden="true">' +
      '<rect x="30" y="6" width="60" height="14" rx="5" fill="' + col + '"/>' +
      '<path d="M26 26 h68 q8 0 8 10 v88 q0 12 -12 12 h-60 q-12 0 -12 -12 v-88 q0 -10 8 -10z" fill="#ffffff" stroke="#e7d6bb" stroke-width="3"/>';
    for (var i = 0; i < coins; i++) {
      var row = Math.floor(i / 6), colI = i % 6;
      var cx = 37 + colI * 10 + (row % 2 ? 5 : 0), cy = 126 - row * 7.5;
      if (cx > 89) cx -= 10;
      var blue = i >= coins - nBlue;
      out += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="5.6" ry="3.8" fill="' + (blue ? '#3b82f6' : '#f5b81c') + '" stroke="' + (blue ? '#1d4ed8' : '#c98a10') + '" stroke-width="1.1"/>';
    }
    out += '<path d="M35 36 q-3 14 -1 30" stroke="#ffffff" stroke-width="4" opacity=".8" fill="none" stroke-linecap="round"/>';
    return out + '</svg>';
  }
  function vJars(k) {
    return '<div class="jars">' + P.POTS.map(function (p) {
      var sub = p === 'save' ? '<span class="tag">' + esc(t('perMonth', { x: S.settings.rate })) + '</span>' + (k.pots.save.blue ? '<br>💧 ' + money(k.pots.save.blue) + ' ' + esc(t('grewAlone')) : '') : '';
      return '<div class="jar" data-act="info" data-v="' + p + '"><button class="info" data-act="info" data-v="' + p + '" aria-label="i">i</button>' + jarSVG(k, p) + '<div class="name" style="color:' + COLORS[p] + '">' + esc(potName(p)) + '</div><div class="amt">' + money(P.potValue(k, p)) + '</div><div class="sub">' + sub + '</div></div>';
    }).join('') + '</div>';
  }

  function enterKid(k) {
    P.tick(S, k, now());
    ui.kid = k.id; ui.tab = 'pots'; ui.showAllHist = false;
    var fresh = k.history.some(function (h) { return h.type === 'allowance' && h.t > k.seenUntil; });
    ui.arrived = fresh;
    k.seenUntil = now();
    store();
    go('kid');
  }

  function vKid() {
    var k = kidById(ui.kid);
    var h = '<div class="top"><span class="avatar">' + k.avatar + '</span><div class="title">' + esc(t('hello', { name: k.name })) + '</div><button class="ghost" data-act="home">' + esc(t('switchKid')) + '</button></div>';
    if (k.unalloc > 0) {
      h += '<div class="banner"><div style="font-size:40px">🎉</div><div class="t">' + (ui.arrived ? esc(t('arrived')) + '<br>' : '') + esc(t('toSplit', { x: money(k.unalloc) })) + '</div><button class="big" data-act="split">' + esc(t('splitNow')) + '</button></div>';
    }
    var tabs = [['pots', t('tabPots')], ['chart', t('tabChart')], ['badges', t('tabBadges')], ['history', t('tabHistory')]];
    if (S.tasks.length) tabs.splice(1, 0, ['tasks', t('tabTasks')]);
    h += '<div class="tabs">' + tabs.map(function (x) { return '<button data-act="tab" data-v="' + x[0] + '" class="' + (ui.tab === x[0] ? 'on' : '') + '">' + esc(x[1]) + '</button>'; }).join('') + '</div>';
    if (ui.tab === 'pots') {
      h += vJars(k);
      h += '<div class="actions"><button class="big c-spend" data-act="want" data-v="spend">🛍️ ' + esc(t('wantSpend')) + '</button>' +
        '<button class="big c-give" data-act="want" data-v="give">💝 ' + esc(t('wantGive')) + '</button>' +
        '<button class="big ghost" data-act="move">↔️ ' + esc(t('move')) + '</button></div>';
      var pend = k.requests.filter(function (r) { return r.status === 'pending'; });
      if (pend.length) h += '<div class="card">' + pend.map(function (r) { return '<div class="row"><span style="font-size:26px">' + REASON_ICON[r.reason] + '</span><b class="grow">' + esc(t('reasons.' + r.reason)) + (r.forWho ? ' · ' + esc(t('forLabel', { x: r.forWho })) : '') + ' · ' + money(r.amount) + '</b><span class="soft">⏳ ' + esc(t('taskPending')) + '</span></div>'; }).join('') + '</div>';
    } else if (ui.tab === 'tasks') h += vKidTasks(k);
    else if (ui.tab === 'chart') h += vChart(k);
    else if (ui.tab === 'badges') h += vBadges(k);
    else if (ui.tab === 'history') h += vHistory(k, false);
    return h;
  }

  function vKidTasks(k) {
    if (!S.tasks.length) return '<p class="soft">' + esc(t('noTasks')) + '</p>';
    return '<div class="card"><h2>' + esc(t('tasksTitle')) + '</h2>' + S.tasks.map(function (task) {
      var pending = k.taskDone.some(function (d) { return d.taskId === task.id && d.status === 'pending'; });
      return '<div class="row" style="padding:8px 0;border-bottom:2px solid var(--line)"><b class="grow">' + esc(task.name) + '</b><span>' + money(task.amount) + '</span>' +
        (pending ? '<span class="soft">⏳ ' + esc(t('taskPending')) + '</span>' : '<button class="c-save" data-act="taskdone" data-v="' + task.id + '">✅ ' + esc(t('taskDoneBtn')) + '</button>') + '</div>';
    }).join('') + '</div>';
  }

  function vChart(k) {
    var pts = k.chart.slice();
    pts.push({ t: now(), gold: k.pots.save.gold, blue: k.pots.save.blue });
    if (pts.length < 3) return '<div class="card center soft">📈 ' + esc(t('chartEmpty')) + '</div>' + (pts.length ? vChartSVG(pts) : '');
    return vChartSVG(pts);
  }
  function vChartSVG(pts) {
    var W = 640, H = 260, pl = 46, pr = 12, pt = 14, pb = 30;
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t; if (t1 === t0) t1 = t0 + P.DAY;
    var max = Math.max(100, Math.max.apply(null, pts.map(function (p) { return p.gold + p.blue; })));
    var step = niceStep(max / 4); max = Math.ceil(max / step) * step;
    function X(tt) { return pl + (tt - t0) / (t1 - t0) * (W - pl - pr); }
    function Y(v) { return pt + (1 - v / max) * (H - pt - pb); }
    var gold = '', top = '', base = 'M' + X(t0) + ',' + Y(0);
    pts.forEach(function (p, i) { gold += (i ? 'L' : 'M') + X(p.t).toFixed(1) + ',' + Y(p.gold).toFixed(1); top += 'L' + X(p.t).toFixed(1) + ',' + Y(p.gold + p.blue).toFixed(1); });
    var goldArea = gold + 'L' + X(t1) + ',' + Y(0) + 'L' + X(t0) + ',' + Y(0) + 'Z';
    var rev = pts.slice().reverse().map(function (p) { return 'L' + X(p.t).toFixed(1) + ',' + Y(p.gold).toFixed(1); }).join('');
    var blueArea = 'M' + X(pts[0].t) + ',' + Y(pts[0].gold + pts[0].blue) + top + rev + 'Z';
    var grid = '';
    for (var v = 0; v <= max; v += step) grid += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#efdfc6"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" font-size="12" text-anchor="end" fill="#7a6248">' + esc(money(v)) + '</text>';
    var lab = function (tt, anchor) { return '<text x="' + X(tt) + '" y="' + (H - 8) + '" font-size="12" text-anchor="' + anchor + '" fill="#7a6248">' + esc(new Date(tt).toLocaleDateString(L().locale, { day: 'numeric', month: 'short' })) + '</text>'; };
    var last = pts[pts.length - 1];
    return '<div class="card chart"><h2>' + esc(t('chartTitle')) + ' · ' + money(last.gold + last.blue) + '</h2>' +
      '<svg viewBox="0 0 ' + W + ' ' + H + '">' + grid + '<path d="' + goldArea + '" fill="#f5b81c" opacity=".85"/><path d="' + blueArea + '" fill="#3b82f6" opacity=".85"/>' +
      lab(t0, 'start') + lab(t1, 'end') + '</svg>' +
      '<div class="legend"><span><i class="dot" style="background:#f5b81c"></i> ' + esc(t('chartGold')) + ' · ' + money(last.gold) + '</span><span><i class="dot" style="background:#3b82f6"></i> ' + esc(t('chartBlue')) + ' · ' + money(last.blue) + '</span></div></div>';
  }
  function niceStep(x) { var p = Math.pow(10, Math.floor(Math.log10(x))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }

  function vBadges(k) {
    return '<div class="badges">' + P.BADGES.map(function (b) {
      var got = k.badges[b.id];
      return '<div class="badge' + (got ? '' : ' off') + '"><div class="i">' + b.icon + '</div><div class="n">' + esc(t('badgeNames.' + b.id)) + '</div><div class="soft" style="font-size:12px">' + (got ? esc(new Date(got).toLocaleDateString(L().locale)) : esc(t('badgeLocked'))) + '</div></div>';
    }).join('') + '</div>';
  }

  function histText(k, e) {
    var vars = { note: e.note, from: e.from ? potName(e.from) : '', to: e.to ? potName(e.to) : '' };
    if (e.type === 'request' || e.type === 'gave' || e.type === 'bought' || e.type === 'refused') vars.note = t('reasons.' + e.note) + ' (' + potName(e.pot) + ')';
    if (e.type === 'badge') vars.note = t('badgeNames.' + e.note);
    if (e.type === 'credit' || e.type === 'debit') {
      var r = e.reason ? t('creditReasons.' + e.reason) : '';
      vars.note = r + (e.note ? ' · ' + e.note : '') + ' (' + potName(e.pot) + ')';
    }
    var s = t('h.' + e.type, vars);
    if (e.forWho) s += ' · ' + t('forLabel', { x: e.forWho });
    if (e.type === 'split' && e.split) s += ' : ' + P.POTS.map(function (p) { return potName(p) + ' ' + money(e.split[p]); }).join(' · ');
    if (e.type === 'reset' && e.after) s += ' : ' + ['unalloc', 'save', 'spend', 'give'].map(function (p) { return potName(p) + ' ' + money(e.after[p]); }).join(' · ');
    return s;
  }
  function amountSign(e) {
    if (['allowance', 'interest', 'credit', 'chores', 'task'].indexOf(e.type) >= 0) return '+';
    if (['gave', 'bought', 'debit'].indexOf(e.type) >= 0) return '−';
    return '';
  }
  function vHistory(k, parent) {
    var list = k.history.slice().reverse();
    var limit = ui.showAllHist ? list.length : 60;
    var h = '', day = '';
    list.slice(0, limit).forEach(function (e) {
      var dl = dateLabel(e.t);
      if (dl !== day) { h += '<div class="hday">' + esc(dl) + '</div>'; day = dl; }
      var sign = amountSign(e);
      var who = e.who === 'kid' ? k.name : t('who.' + e.who);
      h += '<div class="hrow"><div class="ic">' + (H_ICON[e.type] || '•') + '</div><div class="tx">' + esc(histText(k, e)) + '<small>' + esc(who) + ' · ' + esc(timeLabel(e.t)) + '</small></div>' +
        (e.amount && e.type !== 'reset' && e.type !== 'badge' ? '<div class="m ' + (sign === '+' ? 'plus' : sign === '−' ? 'minus' : '') + '">' + sign + money(e.amount) + '</div>' : '') + '</div>';
    });
    if (!list.length) h = '<p class="soft">—</p>';
    if (list.length > limit) h += '<p class="center"><button class="ghost" data-act="morehist">…</button></p>';
    return h;
  }

  // ---------- Fenêtres enfant ----------
  function keepOther() { var el = document.getElementById('wother'); if (el && ui.modal) ui.modal.other = el.value; }
  function openModal(html) { $sheet.innerHTML = html; $modal.classList.add('open'); }
  function closeModal() { $modal.classList.remove('open'); $sheet.innerHTML = ''; ui.modal = null; }

  function stepperRow(id, label, color, val, extra) {
    return '<div class="stepper"><div class="lab"><i class="dot" style="background:' + color + '"></i>' + esc(label) + (extra || '') + '</div>' +
      '<button data-act="step" data-v="' + id + ':-1">−</button><div class="val">' + money(val) + '</div><button data-act="step" data-v="' + id + ':1">+</button></div>';
  }

  // Répartir
  function openSplit() {
    var k = kidById(ui.kid);
    var min = S.settings.minPerPot;
    var start = k.unalloc >= 3 * min ? min : 0;
    ui.modal = { type: 'split', v: { save: start, spend: start, give: start } };
    renderSplit();
  }
  function renderSplit() {
    var k = kidById(ui.kid), v = ui.modal.v;
    var left = k.unalloc - v.save - v.spend - v.give;
    var err = left === 0 ? P.checkSplit(S, k, v) : 'sum';
    openModal('<h2>🫙 ' + esc(t('splitTitle')) + '</h2>' +
      '<p style="font-size:22px;font-weight:800">' + (left ? esc(t('left', { x: money(left) })) : '✅ ' + esc(t('allPlaced'))) + '</p>' +
      (k.unalloc >= 3 * S.settings.minPerPot ? '<p class="soft">' + esc(t('minRule', { x: money(S.settings.minPerPot) })) + '</p>' : '') +
      P.POTS.map(function (p) { return stepperRow(p, potName(p), COLORS[p], v[p]); }).join('') +
      '<div class="row" style="margin-top:14px"><button class="ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="pri big grow" data-act="dosplit" ' + (err ? 'disabled' : '') + '>' + esc(t('ok')) + '</button></div>');
  }
  function stepSplit(p, dir) {
    var k = kidById(ui.kid), v = ui.modal.v;
    var left = k.unalloc - v.save - v.spend - v.give;
    if (dir > 0) { if (left <= 0) return; v[p] += Math.min(100, left); }
    else { if (v[p] <= 0) return; var cents = v[p] % 100; v[p] -= cents || 100; }
    renderSplit();
  }

  // Déplacer
  function openMove() {
    var k = kidById(ui.kid);
    var from = P.POTS.slice().sort(function (a, b) { return P.potValue(k, b) - P.potValue(k, a); })[0];
    ui.modal = { type: 'move', from: from, to: from === 'spend' ? 'save' : 'spend', amount: 0 };
    renderMove();
  }
  function renderMove() {
    var k = kidById(ui.kid), m = ui.modal;
    var max = P.maxMove(S, k, m.from, m.to);
    if (m.amount > max) m.amount = max;
    var pickRow = function (which) {
      return '<div class="pick" style="grid-template-columns:repeat(3,1fr)">' + P.POTS.map(function (p) {
        var dis = which === 'to' && p === m.from;
        return '<button data-act="mv' + which + '" data-v="' + p + '" class="' + (m[which] === p ? 'on' : '') + '" ' + (dis ? 'disabled' : '') + ' style="color:' + COLORS[p] + '">' + esc(potName(p)) + '<br><small>' + money(P.potValue(k, p)) + '</small></button>';
      }).join('') + '</div>';
    };
    openModal('<h2>↔️ ' + esc(t('moveTitle')) + '</h2>' +
      '<h3>' + esc(t('from')) + '</h3>' + pickRow('from') + '<h3>' + esc(t('to')) + '</h3>' + pickRow('to') +
      stepperRow('mv', t('pAmount'), COLORS[m.from], m.amount) +
      '<p class="soft">' + (max > 0 ? esc(t('maxMove', { x: money(max) })) : '🙋 ' + esc(t('floorRule', { x: S.settings.minPct }))) + '</p>' +
      '<div class="row"><button class="ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="pri big grow" data-act="domove" ' + (m.amount > 0 ? '' : 'disabled') + '>' + esc(t('ok')) + '</button></div>');
  }

  // Explication d'un pot
  function openInfo(pot) {
    var rate = S.settings.rate, a = 1000;
    var b = Math.round(a * Math.pow(1 + rate / 100, 12));
    var inf = L().info[pot];
    var icon = { save: '🌱', spend: '🛍️', give: '💝' }[pot];
    openModal('<h2 style="color:' + COLORS[pot] + '">' + icon + ' ' + esc(inf.title) + '</h2>' +
      inf.lines.map(function (l) { return '<p style="font-size:19px;margin:12px 0">' + esc(String(l).replace('{rate}', rate).replace('{a}', money(a)).replace('{b}', money(b))) + '</p>'; }).join('') +
      '<p><button class="pri big" style="width:100%" data-act="close">' + esc(t('close')) + '</button></p>');
  }

  // Je veux dépenser / donner
  function openWant(pot) {
    var k = kidById(ui.kid);
    ui.modal = { type: 'want', pot: pot, amount: Math.min(100, P.potValue(k, pot)), reason: pot === 'give' ? 'gift' : 'toy', person: pot === 'give' ? null : 'me', other: '' };
    renderWant();
  }
  function renderWant() {
    var k = kidById(ui.kid), m = ui.modal;
    var reasons = m.pot === 'give' ? REASONS_GIVE : REASONS_SPEND;
    openModal('<h2>' + (m.pot === 'give' ? '💝 ' + esc(t('wantGive')) : '🛍️ ' + esc(t('wantSpend'))) + '</h2>' +
      '<p class="soft">' + esc(potName(m.pot)) + ' : ' + money(P.potValue(k, m.pot)) + '</p>' +
      '<div class="pick">' + reasons.map(function (r) { return '<button data-act="reason" data-v="' + r + '" class="' + (m.reason === r ? 'on' : '') + '"><span style="font-size:34px">' + REASON_ICON[r] + '</span><br>' + esc(t('reasons.' + r)) + '</button>'; }).join('') + '</div>' +
      '<h3>' + esc(t('forWho')) + '</h3><div class="pick">' + (m.pot === 'give' ? PEOPLE_GIVE : PEOPLE_SPEND).map(function (w) { return '<button data-act="person" data-v="' + w + '" class="' + (m.person === w ? 'on' : '') + '">' + esc(t('people.' + w)) + '</button>'; }).join('') + '</div>' +
      (m.person === 'other' || m.person === 'friend' || m.person === 'charity' ? '<label class="field"><span>' + esc(t('forWhoOther')) + '</span><input id="wother" maxlength="30" value="' + esc(m.other) + '"></label>' : '') +
      stepperRow('want', t('pAmount'), COLORS[m.pot], m.amount) +
      '<div class="err" id="werr"></div>' +
      '<div class="row"><button class="ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="pri big grow" data-act="dowant" ' + (m.amount > 0 ? '' : 'disabled') + '>' + esc(t('ok')) + '</button></div>');
  }

  // ---------- Espace parent ----------
  function pendingCount() {
    var n = 0;
    S.kids.forEach(function (k) {
      n += k.requests.filter(function (r) { return r.status === 'pending'; }).length;
      n += k.taskDone.filter(function (d) { return d.status === 'pending'; }).length;
    });
    return n;
  }
  function vParent() {
    var pc = pendingCount();
    var h = '<div class="top"><div class="title">🔒 ' + esc(t('parentSpace')) + '</div><button class="pri" data-act="home">' + esc(t('pLeave')) + '</button></div>';
    h += '<div class="tabs">' + [['kids', t('pKids')], ['requests', t('pRequests') + (pc ? ' (' + pc + ')' : '')], ['settings', t('pSettings')]].map(function (x) {
      return '<button data-act="ptab" data-v="' + x[0] + '" class="' + (ui.ptab === x[0] ? 'on' : '') + '">' + esc(x[1]) + '</button>';
    }).join('') + '</div>';
    if (ui.ptab === 'kids') h += vPKids();
    else if (ui.ptab === 'requests') h += vPRequests();
    else h += vPSettings();
    return h;
  }

  function vPKids() {
    var h = '<div class="kidtabs">' + S.kids.map(function (k) {
      return '<button data-act="pkid" data-v="' + k.id + '" class="' + (ui.pkid === k.id ? 'pri' : 'ghost') + '">' + k.avatar + ' ' + esc(k.name) + '</button>';
    }).join('') + '<button class="ghost" data-act="addkid">＋ ' + esc(t('addKid')) + '</button></div>';
    var k = kidById(ui.pkid) || S.kids[0];
    if (!k) return h;
    ui.pkid = k.id;
    P.tick(S, k, now());
    var age = P.ageAt(k.birth, now());
    var next = P.nextPayAfter(now(), S.settings);
    var choreDone = k.choreWeek === P.payWeek(now(), S.settings);
    h += '<div class="card"><div class="row sp"><h2 style="margin:0">' + k.avatar + ' ' + esc(k.name) + ' · ' + age + ' ' + (S.lang === 'en' ? 'y' : S.lang === 'lt' ? 'm.' : 'ans') + '</h2><button class="ghost" data-act="editkid">✏️ ' + esc(t('pEditKid')) + '</button></div>' +
      '<p class="soft">' + esc(t('pWeekly', { x: money(age * 100) })) + ' · ' + esc(t('pNextPay', { x: new Date(next).toLocaleString(L().locale, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })) + '</p>' +
      (k.unalloc ? '<p><span class="tag" style="background:var(--un)">' + esc(t('unalloc')) + ' : ' + money(k.unalloc) + '</span></p>' : '') +
      vJars(k) +
      '<div class="actions">' +
      '<button class="big c-save" data-act="chores" ' + (choreDone ? 'disabled' : '') + '>🧹 ' + esc(choreDone ? t('pChoresDone') : t('pChores', { x: money(S.settings.choreBonus) })) + '</button>' +
      '<button class="big" data-act="addmoney">➕➖ ' + esc(t('pAddMoney')) + '</button>' +
      '<button class="big" data-act="reset">🛠️ ' + esc(t('pReset')) + '</button></div>' +
      '<label class="switch" style="margin-top:14px"><input type="checkbox" data-act="skip" ' + (k.skip ? 'checked' : '') + '> ' + esc(t('pSkip')) + '</label></div>';
    h += '<h2>' + esc(t('tabHistory')) + '</h2>' + vHistory(k, true);
    return h;
  }

  function vPRequests() {
    var h = '', any = false;
    S.kids.forEach(function (k) {
      k.requests.filter(function (r) { return r.status === 'pending'; }).forEach(function (r) {
        any = true;
        h += '<div class="card req"><span style="font-size:32px">' + REASON_ICON[r.reason] + '</span><div class="grow"><b>' + k.avatar + ' ' + esc(k.name) + ' : ' + esc(t('reasons.' + r.reason)) + (r.forWho ? ' · ' + esc(t('forLabel', { x: r.forWho })) : '') + ' · ' + money(r.amount) + '</b><br><small class="soft">' + esc(potName(r.pot)) + ' (' + money(P.potValue(k, r.pot)) + ') · ' + esc(dateLabel(r.t)) + '</small></div>' +
          '<button class="danger" data-act="decide" data-v="' + k.id + ':' + r.id + ':0">' + esc(t('refuse')) + '</button><button class="c-save" data-act="decide" data-v="' + k.id + ':' + r.id + ':1">' + esc(t('approve')) + '</button></div>';
      });
      k.taskDone.filter(function (d) { return d.status === 'pending'; }).forEach(function (d) {
        any = true;
        h += '<div class="card req"><span style="font-size:32px">✅</span><div class="grow"><b>' + k.avatar + ' ' + esc(k.name) + ' : ' + esc(d.name) + ' · ' + money(d.amount) + '</b><br><small class="soft">' + esc(dateLabel(d.t)) + '</small></div>' +
          '<button class="danger" data-act="dtask" data-v="' + k.id + ':' + d.id + ':0">' + esc(t('refuse')) + '</button><button class="c-save" data-act="dtask" data-v="' + k.id + ':' + d.id + ':1">' + esc(t('approve')) + '</button></div>';
      });
    });
    return any ? h : '<p class="soft">' + esc(t('pNoRequests')) + '</p>';
  }

  function vPSettings() {
    var s = S.settings;
    var days = L().days.map(function (d, i) { return '<option value="' + i + '"' + (s.payDay === i ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('');
    var hours = ''; for (var i = 0; i < 24; i++) hours += '<option value="' + i + '"' + (s.payHour === i ? ' selected' : '') + '>' + String(i).padStart(2, '0') + ':00</option>';
    var langs = Object.keys(I18N).map(function (c) { return '<option value="' + c + '"' + (S.lang === c ? ' selected' : '') + '>' + esc(I18N[c].langName) + '</option>'; }).join('');
    var tasks = S.tasks.map(function (tk) { return '<div class="row" style="padding:6px 0"><span class="grow">' + esc(tk.name) + '</span><b>' + money(tk.amount) + '</b><button class="danger" data-act="deltask" data-v="' + tk.id + '">✕</button></div>'; }).join('');
    return '<div class="card"><label class="field"><span>' + esc(t('sLang')) + '</span><select data-set="lang">' + langs + '</select></label>' +
      '<label class="field"><span>' + esc(t('sRate')) + '</span><input data-set="rate" inputmode="decimal" value="' + s.rate + '"></label>' +
      '<div class="row"><label class="field grow"><span>' + esc(t('sPayDay')) + '</span><select data-set="payDay">' + days + '</select></label>' +
      '<label class="field grow"><span>' + esc(t('sPayHour')) + '</span><select data-set="payHour">' + hours + '</select></label></div>' +
      '<label class="field"><span>' + esc(t('sChore')) + ' (€)</span><input data-set="choreBonus" inputmode="decimal" value="' + (s.choreBonus / 100) + '"></label>' +
      '<label class="field"><span>' + esc(t('sMinPct')) + '</span><input data-set="minPct" inputmode="numeric" value="' + s.minPct + '"></label></div>' +
      '<div class="card"><h2>' + esc(t('sTasks')) + '</h2>' + tasks +
      '<div class="row"><input id="tname" class="grow" placeholder="' + esc(t('sTaskName')) + '" style="padding:12px;border-radius:14px;border:2px solid var(--line)"><input id="tamt" inputmode="decimal" placeholder="0,50 €" style="width:100px;padding:12px;border-radius:14px;border:2px solid var(--line)"><button class="pri" data-act="addtask">' + esc(t('sAddTask')) + '</button></div></div>' +
      '<div class="card"><h2>' + esc(t('sBackup')) + '</h2><div class="row"><button class="pri" data-act="export">💾 ' + esc(t('sExport')) + '</button><button data-act="import">📂 ' + esc(t('sImport')) + '</button><input type="file" id="impfile" accept="application/json,.json" style="display:none"></div></div>' +
      '<div class="card"><h2>' + esc(t('sParentCode')) + '</h2><div class="row"><input id="newpcode" type="password" inputmode="numeric" maxlength="6" placeholder="••••" style="padding:12px;border-radius:14px;border:2px solid var(--line)"><button class="pri" data-act="setpcode">' + esc(t('ok')) + '</button></div></div>';
  }

  // Parent : ajouter / retirer
  function openAddMoney() {
    ui.modal = { type: 'addmoney' };
    var pots = ['unalloc', 'save', 'spend', 'give'].map(function (p) { return '<option value="' + p + '">' + esc(potName(p)) + '</option>'; }).join('');
    var reasons = Object.keys(L().creditReasons).map(function (r) { return '<option value="' + r + '">' + esc(t('creditReasons.' + r)) + '</option>'; }).join('');
    openModal('<h2>➕➖ ' + esc(t('pAddMoney')) + '</h2>' +
      '<label class="field"><span>' + esc(t('pAmount')) + ' (€)</span><input id="amt" inputmode="decimal" placeholder="10"></label>' +
      '<label class="field"><span>' + esc(t('pPot')) + '</span><select id="apot">' + pots + '</select></label>' +
      '<label class="field"><span>' + esc(t('pReason')) + '</span><select id="areason">' + reasons + '</select></label>' +
      '<label class="field"><span>' + esc(t('pNote')) + '</span><input id="anote" maxlength="60"></label>' +
      '<div class="err" id="aerr"></div>' +
      '<div class="row"><button class="ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="danger grow" data-act="doadd" data-v="-1">➖ ' + esc(t('pRemove')) + '</button><button class="c-save grow" data-act="doadd" data-v="1">➕ ' + esc(t('pAdd')) + '</button></div>');
  }
  function openReset() {
    var k = kidById(ui.pkid);
    ui.modal = { type: 'reset' };
    var cur = { unalloc: k.unalloc, save: P.saveTotal(k), spend: k.pots.spend, give: k.pots.give };
    openModal('<h2>🛠️ ' + esc(t('pReset')) + '</h2><p class="soft">' + esc(t('pResetHint')) + '</p>' +
      ['unalloc', 'save', 'spend', 'give'].map(function (p) { return '<label class="field"><span style="color:' + COLORS[p] + '">' + esc(potName(p)) + ' (€)</span><input id="r_' + p + '" inputmode="decimal" value="' + (cur[p] / 100) + '"></label>'; }).join('') +
      '<label class="field"><span>' + esc(t('pNote')) + '</span><input id="rnote" maxlength="60"></label><div class="err" id="rerr"></div>' +
      '<div class="row"><button class="ghost" data-act="close">' + esc(t('cancel')) + '</button><button class="pri grow big" data-act="doreset">' + esc(t('ok')) + '</button></div>');
  }

  // ---------- Petits outils ----------
  var toastTimer;
  function toast(msg) {
    var el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg; el.style.display = 'block';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.style.display = 'none'; }, 3000);
  }
  function announceBadges(k, before) {
    var fresh = Object.keys(k.badges).filter(function (b) { return !before[b]; });
    if (fresh.length) {
      var b = P.BADGES.find(function (x) { return x.id === fresh[0]; });
      setTimeout(function () { toast(b.icon + ' ' + t('badgeNames.' + b.id)); }, 400);
    }
  }
  function snapshotBadges(k) { return Object.assign({}, k.badges); }

  function doExport() {
    var data = P.exportJSON(S);
    var name = 'les-3-pots-' + new Date().toISOString().slice(0, 10) + '.json';
    var blob = new Blob([data], { type: 'application/json' });
    try {
      var file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: name }).catch(function () {});
        return;
      }
    } catch (e) {}
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function doImport(file) {
    var r = new FileReader();
    r.onload = function () {
      var st;
      try { st = P.importJSON(r.result); } catch (e) { toast(t('sImportBad')); return; }
      if (!confirm(t('sImportConfirm'))) return;
      S = st; store(); ui.pkid = S.kids[0] && S.kids[0].id; toast(t('sImportOk')); render();
    };
    r.readAsText(file);
  }

  // ---------- Événements ----------
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.tagName === 'INPUT') return;
    var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    var k = ui.screen === 'kid' ? kidById(ui.kid) : kidById(ui.pkid);
    var t0 = now(), before;
    switch (act) {
      case 'setlang': S.lang = v; store(); go(startScreen()); break;
      case 'key': onKey(v); break;
      case 'del': ui.pin = ui.pin.slice(0, -1); ui.pinErr = ''; render(); break;
      case 'pinok': onPinOk(); break;
      case 'pinback': go('home'); break;
      case 'recoveryok':
        S.parent = { pin: P.hash(ui.setup.pin), recovery: P.hash(ui.setup.recovery.replace(/-/g, '')) };
        ui.setup = {}; store(); go(startScreen()); break;
      case 'forgot': go('recover'); break;
      case 'dorecover':
        var rc = document.getElementById('rc').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        var np = document.getElementById('np').value.trim();
        if (P.hash(rc) !== S.parent.recovery) { document.getElementById('rcerr').textContent = t('wrongCode'); break; }
        if (!/^\d{4,6}$/.test(np)) { document.getElementById('rcerr').textContent = t('setupParentHint'); break; }
        S.parent.pin = P.hash(np); store(); toast(t('sSaved')); go('ppin'); break;
      case 'avatar': ui.setup.avatar = v; Array.prototype.forEach.call(el.parentNode.children, function (b) { b.classList.toggle('on', b === el); }); break;
      case 'savekid': saveKidForm(v); break;
      case 'closekidform': closeModal(); break;
      case 'home': go('home'); break;
      case 'toparent': go('ppin'); break;
      case 'pickkid': ui.kid = v; go('kidpin'); break;
      case 'tab': ui.tab = v; ui.showAllHist = false; render(); break;
      case 'morehist': ui.showAllHist = true; render(); break;
      case 'close': closeModal(); break;
      case 'split': openSplit(); break;
      case 'step':
        var parts = v.split(':'), dir = +parts[1];
        if (ui.modal.type === 'split') stepSplit(parts[0], dir);
        else if (ui.modal.type === 'move') { var mx = P.maxMove(S, k, ui.modal.from, ui.modal.to); ui.modal.amount = Math.max(0, Math.min(mx, dir > 0 ? ui.modal.amount + 100 : ui.modal.amount - (ui.modal.amount % 100 || 100))); if (dir > 0 && ui.modal.amount + 100 > mx && ui.modal.amount < mx) ui.modal.amount = mx; renderMove(); }
        else if (ui.modal.type === 'want') { keepOther(); var mw = P.potValue(k, ui.modal.pot); ui.modal.amount = Math.max(0, Math.min(mw, dir > 0 ? ui.modal.amount + 100 : ui.modal.amount - (ui.modal.amount % 100 || 100))); renderWant(); }
        break;
      case 'dosplit':
        before = snapshotBadges(k);
        if (!P.doSplit(S, k, ui.modal.v, t0)) { store(); closeModal(); ui.arrived = false; render(); announceBadges(k, before); }
        break;
      case 'move': openMove(); break;
      case 'mvfrom': ui.modal.from = v; if (ui.modal.to === v) ui.modal.to = P.POTS.find(function (p) { return p !== v; }); ui.modal.amount = 0; renderMove(); break;
      case 'mvto': ui.modal.to = v; renderMove(); break;
      case 'domove':
        var me = P.doMove(S, k, ui.modal.from, ui.modal.to, ui.modal.amount, t0);
        if (me === 'floor') toast(t('floorRule', { x: S.settings.minPct })); else if (!me) { store(); closeModal(); render(); }
        break;
      case 'want': openWant(v); break;
      case 'reason': keepOther(); ui.modal.reason = v; renderWant(); break;
      case 'person': keepOther(); ui.modal.person = v; renderWant(); break;
      case 'dowant':
        keepOther();
        var m = ui.modal, who = '';
        if (!m.person) { document.getElementById('werr').textContent = t('forWhoNeeded'); break; }
        if (m.person === 'other') { who = m.other.trim(); if (!who) { document.getElementById('werr').textContent = t('forWhoNeeded'); break; } }
        else if (m.person === 'me') who = '';
        else who = t('people.' + m.person) + (m.other.trim() && (m.person === 'friend' || m.person === 'charity') ? ' : ' + m.other.trim() : '');
        if (!P.request(S, k, m.pot, m.amount, m.reason, who, t0)) { store(); closeModal(); render(); toast(t('requestSent')); }
        break;
      case 'info': openInfo(v); break;
      case 'taskdone':
        if (!P.taskDone(S, k, v, t0)) { store(); render(); toast(t('requestSent')); }
        break;
      // Parent
      case 'ptab': ui.ptab = v; render(); break;
      case 'pkid': ui.pkid = v; ui.showAllHist = false; render(); break;
      case 'addkid': ui.setup.avatar = null; openModal(vKidForm(null, false)); break;
      case 'editkid': ui.setup.avatar = k.avatar; openModal(vKidForm(k, false) + '<div class="card" style="max-width:560px;margin:12px auto"><button class="danger" data-act="delkid">🗑️ ' + esc(t('pDeleteKid')) + '</button></div>'); break;
      case 'delkid':
        var typed = prompt(t('pDeleteConfirm') + ' ' + k.name);
        if (typed != null && typed.trim() === k.name) { S.kids = S.kids.filter(function (x) { return x.id !== k.id; }); ui.pkid = S.kids[0] && S.kids[0].id; store(); closeModal(); if (!S.kids.length) go('firstkid'); else render(); }
        break;
      case 'chores': before = snapshotBadges(k); if (!P.choreBonus(S, k, t0)) { store(); render(); toast('🧹 +' + money(S.settings.choreBonus) + ' · ' + k.name); } break;
      case 'addmoney': openAddMoney(); break;
      case 'doadd':
        var amt = parseMoney(document.getElementById('amt').value);
        if (!(amt > 0)) { document.getElementById('aerr').textContent = '⚠️ ' + t('pAmount'); break; }
        P.parentCredit(S, k, document.getElementById('apot').value, amt * +v, document.getElementById('areason').value, document.getElementById('anote').value.trim(), t0);
        store(); closeModal(); render(); toast(t('sSaved'));
        break;
      case 'reset': openReset(); break;
      case 'doreset':
        var vals = {}, bad = false;
        ['unalloc', 'save', 'spend', 'give'].forEach(function (p) { var x = parseMoney(document.getElementById('r_' + p).value); if (!(x >= 0)) bad = true; vals[p] = x; });
        if (bad) { document.getElementById('rerr').textContent = '⚠️ ' + t('pAmount'); break; }
        P.parentSet(S, k, vals, document.getElementById('rnote').value.trim(), t0);
        store(); closeModal(); render(); toast(t('sSaved'));
        break;
      case 'decide':
        var a = v.split(':'), dk = kidById(a[0]);
        P.decideRequest(S, dk, a[1], a[2] === '1', t0); store(); render();
        break;
      case 'dtask':
        var b2 = v.split(':'), tk = kidById(b2[0]);
        P.decideTask(S, tk, b2[1], b2[2] === '1', t0); store(); render();
        break;
      case 'addtask':
        var tn = document.getElementById('tname').value.trim(), ta = parseMoney(document.getElementById('tamt').value);
        if (tn && ta > 0) { S.tasks.push({ id: P.uid(), name: tn.slice(0, 40), amount: ta }); store(); render(); }
        break;
      case 'deltask': S.tasks = S.tasks.filter(function (x) { return x.id !== v; }); store(); render(); break;
      case 'export': doExport(); break;
      case 'import': document.getElementById('impfile').click(); break;
      case 'setpcode':
        var pc = document.getElementById('newpcode').value.trim();
        if (/^\d{4,6}$/.test(pc)) { S.parent.pin = P.hash(pc); store(); toast(t('sSaved')); render(); } else toast(t('setupParentHint'));
        break;
    }
  });

  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el.id === 'impfile' && el.files && el.files[0]) { doImport(el.files[0]); el.value = ''; return; }
    if (el.getAttribute('data-act') === 'skip') { var k = kidById(ui.pkid); P.tick(S, k, now()); k.skip = el.checked; store(); return; }
    var key = el.getAttribute('data-set');
    if (!key) return;
    P.tickAll(S, now()); // on applique les anciens réglages jusqu'à maintenant
    var s = S.settings;
    if (key === 'lang') S.lang = el.value;
    else if (key === 'rate') { var r = parseFloat(String(el.value).replace(',', '.')); if (r >= 0 && r <= 100) s.rate = r; }
    else if (key === 'payDay') s.payDay = +el.value;
    else if (key === 'payHour') s.payHour = +el.value;
    else if (key === 'choreBonus') { var c = parseMoney(el.value); if (c >= 0) s.choreBonus = c; }
    else if (key === 'minPct') { var m = parseInt(el.value, 10); if (m >= 0 && m <= 33) s.minPct = m; }
    store(); render(); toast(t('sSaved'));
  });

  $modal.addEventListener('click', function (ev) { if (ev.target === $modal) closeModal(); });

  // Quand l'app passe en arrière-plan, on reverrouille.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (ui.screen === 'kid' || ui.screen === 'parent' || ui.screen === 'kidpin' || ui.screen === 'ppin') go('home'); }
    else { P.tickAll(S, now()); store(); render(); }
  });
  setInterval(function () {
    if (ui.modal) return;
    var before = JSON.stringify(S.kids.map(function (k) { return k.history.length; }));
    P.tickAll(S, now());
    if (JSON.stringify(S.kids.map(function (k) { return k.history.length; })) !== before) { store(); render(); }
  }, 30000);

  // Démarrage
  P.tickAll(S, now()); store();
  go(startScreen());
  window.__pots = { get S() { return S; }, ui: ui, render: render };
})();
