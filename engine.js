/* Les 3 pots — moteur (sans interface). Montants en centimes. */
(function (root) {
  'use strict';

  var DAY = 86400000;
  var POTS = ['save', 'spend', 'give'];

  function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

  // Hachage simple : ce code protège des enfants, pas d'un pirate.
  function hash(s) {
    var h = 2166136261 >>> 0;
    s = 'pots:' + s;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h.toString(16);
  }

  function newState() {
    return {
      v: 1,
      lang: null,
      parent: null, // { pin, recovery }
      settings: { payDay: 6, payHour: 9, rate: 10, choreBonus: 300, minPerPot: 100, minPct: 10 },
      tasks: [],    // { id, name, amount }
      kids: []
    };
  }

  function newKid(name, birth, pin, avatar, now) {
    return {
      id: uid(), name: name, birth: birth, pin: hash(pin), avatar: avatar || '🦊',
      created: now,
      unalloc: 0,
      pots: { save: { gold: 0, blue: 0 }, spend: 0, give: 0 },
      clock: now,          // dernier instant traité
      area: 0,             // somme (solde épargne × ms) depuis le dernier calcul d'intérêts
      skip: false,         // pas d'argent de poche au prochain versement
      choreWeek: null,     // semaine du dernier bonus tâches/devoirs
      lastSaveOut: now,    // dernier retrait de l'épargne
      seenUntil: now,      // dernière visite de l'enfant
      history: [],         // { id, t, who, type, amount, pot, from, to, note }
      chart: [{ t: now, gold: 0, blue: 0 }],
      badges: {},          // id -> t
      requests: [],        // { id, t, pot, amount, reason, status }
      taskDone: [],        // { id, t, taskId, status }
      stats: { gives: 0, buys: 0, tasks: 0, splits: 0 }
    };
  }

  function saveTotal(k) { return k.pots.save.gold + k.pots.save.blue; }
  function potValue(k, p) { return p === 'save' ? saveTotal(k) : k.pots[p]; }
  function totalOf(k) { return k.unalloc + saveTotal(k) + k.pots.spend + k.pots.give; }

  function ageAt(birth, t) {
    var b = new Date(birth + 'T00:00:00'), d = new Date(t);
    var a = d.getFullYear() - b.getFullYear();
    if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) a--;
    return Math.max(0, a);
  }

  // Prochain versement strictement après t.
  function nextPayAfter(t, s) {
    var d = new Date(t);
    d.setHours(s.payHour, 0, 0, 0);
    var diff = (s.payDay - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    while (d.getTime() <= t) d.setDate(d.getDate() + 7);
    return d.getTime();
  }
  // Prochain 1er du mois (minuit) strictement après t.
  function nextMonthAfter(t) {
    var d = new Date(t);
    var m = new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0, 0);
    return m.getTime();
  }
  function prevMonthLength(t) {
    var d = new Date(t);
    var start = new Date(d.getFullYear(), d.getMonth() - 1, 1).getTime();
    return t - start;
  }
  // Identifiant de semaine de versement (date du dernier versement passé).
  function payWeek(t, s) { return nextPayAfter(t - 7 * DAY, s); }

  function log(k, e) {
    e.id = uid();
    k.history.push(e);
    return e;
  }

  function addSave(k, cents) { k.pots.save.gold += cents; }
  function takeSave(k, cents) {
    var tot = saveTotal(k);
    if (cents > tot) cents = tot;
    var blue = tot ? Math.round(cents * k.pots.save.blue / tot) : 0;
    if (blue > k.pots.save.blue) blue = k.pots.save.blue;
    var gold = cents - blue;
    if (gold > k.pots.save.gold) { blue += gold - k.pots.save.gold; gold = k.pots.save.gold; }
    k.pots.save.gold -= gold; k.pots.save.blue -= blue;
    return cents;
  }
  function addTo(k, pot, cents) {
    if (pot === 'unalloc') k.unalloc += cents;
    else if (pot === 'save') addSave(k, cents);
    else k.pots[pot] += cents;
  }
  function takeFrom(k, pot, cents, now) {
    if (pot === 'unalloc') { cents = Math.min(cents, k.unalloc); k.unalloc -= cents; return cents; }
    if (pot === 'save') { if (cents > 0) k.lastSaveOut = now; return takeSave(k, cents); }
    cents = Math.min(cents, k.pots[pot]); k.pots[pot] -= cents; return cents;
  }

  // Fait avancer le temps : versements hebdomadaires et intérêts mensuels.
  function tick(state, k, now) {
    var s = state.settings;
    var t = k.clock;
    var guard = 0;
    while (guard++ < 2000) {
      var np = nextPayAfter(t, s), nm = nextMonthAfter(t);
      var next = Math.min(np, nm);
      if (next > now) break;
      k.area += saveTotal(k) * (next - t);
      t = next;
      if (nm === next) {
        var len = prevMonthLength(next);
        var interest = Math.round(k.area * (s.rate / 100) / len);
        k.area = 0;
        if (interest > 0) {
          k.pots.save.blue += interest;
          log(k, { t: next, who: 'app', type: 'interest', amount: interest, pot: 'save' });
        }
      }
      if (np === next) {
        if (k.skip) {
          k.skip = false;
          log(k, { t: next, who: 'app', type: 'skipped', amount: 0 });
        } else {
          var age = ageAt(k.birth, next);
          var amount = age * 100;
          if (amount > 0) {
            k.unalloc += amount;
            log(k, { t: next, who: 'app', type: 'allowance', amount: amount, pot: 'unalloc', note: String(age) });
          }
        }
        k.chart.push({ t: next, gold: k.pots.save.gold, blue: k.pots.save.blue });
      }
    }
    k.area += saveTotal(k) * (now - t);
    k.clock = now;
    checkBadges(k, now);
  }

  function tickAll(state, now) { state.kids.forEach(function (k) { tick(state, k, now); }); }

  // --- Répartition de l'argent « à répartir » ---
  function checkSplit(state, k, split) {
    var sum = split.save + split.spend + split.give;
    if (sum !== k.unalloc) return 'sum';
    var min = state.settings.minPerPot;
    if (k.unalloc >= 3 * min) {
      for (var i = 0; i < 3; i++) if (split[POTS[i]] < min) return 'min';
    }
    for (var j = 0; j < 3; j++) if (split[POTS[j]] < 0) return 'sum';
    return null;
  }
  function doSplit(state, k, split, now) {
    tick(state, k, now);
    var err = checkSplit(state, k, split);
    if (err) return err;
    k.unalloc = 0;
    addSave(k, split.save); k.pots.spend += split.spend; k.pots.give += split.give;
    log(k, { t: now, who: 'kid', type: 'split', amount: split.save + split.spend + split.give, split: { save: split.save, spend: split.spend, give: split.give } });
    k.stats.splits++;
    checkBadges(k, now);
    return null;
  }

  // --- Déplacement par l'enfant (chaque pot garde au moins minPct % du total) ---
  // Épargner et Donner gardent au moins minPct % ; Dépenser peut descendre à 0.
  var KEEP = ['save', 'give'];
  function floorOf(state, k) {
    var total = saveTotal(k) + k.pots.spend + k.pots.give;
    return Math.ceil(total * state.settings.minPct / 100);
  }
  function checkMove(state, k, from, to, cents) {
    if (cents <= 0 || from === to) return 'amount';
    if (cents > potValue(k, from)) return 'amount';
    var floor = floorOf(state, k);
    var after = { save: saveTotal(k), spend: k.pots.spend, give: k.pots.give };
    after[from] -= cents; after[to] += cents;
    if (KEEP.indexOf(from) >= 0 && after[from] < floor) return 'floor';
    return null;
  }
  function maxMove(state, k, from, to) {
    var v = potValue(k, from);
    if (KEEP.indexOf(from) < 0) return v;
    return Math.max(0, v - floorOf(state, k));
  }
  function doMove(state, k, from, to, cents, now) {
    tick(state, k, now);
    var err = checkMove(state, k, from, to, cents);
    if (err) return err;
    takeFrom(k, from, cents, now); addTo(k, to, cents);
    log(k, { t: now, who: 'kid', type: 'move', amount: cents, from: from, to: to });
    return null;
  }

  // --- Demandes « Je veux dépenser / donner » ---
  function request(state, k, pot, cents, reason, forWho, now) {
    if (cents <= 0 || cents > potValue(k, pot)) return 'amount';
    var r = { id: uid(), t: now, pot: pot, amount: cents, reason: reason, forWho: forWho || '', status: 'pending' };
    k.requests.push(r);
    log(k, { t: now, who: 'kid', type: 'request', amount: cents, pot: pot, note: reason, forWho: r.forWho });
    return null;
  }
  function decideRequest(state, k, rid, ok, now) {
    tick(state, k, now);
    var r = k.requests.find(function (x) { return x.id === rid; });
    if (!r || r.status !== 'pending') return 'gone';
    if (ok) {
      if (r.amount > potValue(k, r.pot)) return 'amount';
      takeFrom(k, r.pot, r.amount, now);
      r.status = 'ok';
      if (r.pot === 'give') k.stats.gives++; else k.stats.buys++;
      log(k, { t: now, who: 'parent', type: r.pot === 'give' ? 'gave' : 'bought', amount: r.amount, pot: r.pot, note: r.reason, forWho: r.forWho });
    } else {
      r.status = 'no';
      log(k, { t: now, who: 'parent', type: 'refused', amount: r.amount, pot: r.pot, note: r.reason, forWho: r.forWho });
    }
    checkBadges(k, now);
    return null;
  }

  // --- Actions du parent ---
  function parentCredit(state, k, pot, cents, reason, note, now) {
    tick(state, k, now);
    if (cents > 0) addTo(k, pot, cents);
    else cents = -takeFrom(k, pot, -cents, now);
    log(k, { t: now, who: 'parent', type: cents >= 0 ? 'credit' : 'debit', amount: Math.abs(cents), pot: pot, reason: reason, note: note });
    checkBadges(k, now);
  }
  function parentSet(state, k, values, note, now) {
    tick(state, k, now);
    var before = { unalloc: k.unalloc, save: saveTotal(k), spend: k.pots.spend, give: k.pots.give };
    ['unalloc', 'save', 'spend', 'give'].forEach(function (p) {
      var d = values[p] - before[p];
      if (d > 0) addTo(k, p, d); else if (d < 0) takeFrom(k, p, -d, now);
    });
    log(k, { t: now, who: 'parent', type: 'reset', amount: totalOf(k), before: before, after: values, note: note });
    checkBadges(k, now);
  }
  function choreBonus(state, k, now) {
    tick(state, k, now);
    var w = payWeek(now, state.settings);
    if (k.choreWeek === w) return 'done';
    k.choreWeek = w;
    var a = state.settings.choreBonus;
    k.unalloc += a;
    log(k, { t: now, who: 'parent', type: 'chores', amount: a, pot: 'unalloc' });
    return null;
  }
  function taskDone(state, k, taskId, now) {
    var task = state.tasks.find(function (x) { return x.id === taskId; });
    if (!task) return 'gone';
    if (k.taskDone.some(function (d) { return d.taskId === taskId && d.status === 'pending'; })) return 'dup';
    k.taskDone.push({ id: uid(), t: now, taskId: taskId, status: 'pending', name: task.name, amount: task.amount });
    return null;
  }
  function decideTask(state, k, did, ok, now) {
    tick(state, k, now);
    var d = k.taskDone.find(function (x) { return x.id === did; });
    if (!d || d.status !== 'pending') return 'gone';
    d.status = ok ? 'ok' : 'no';
    if (ok) {
      k.unalloc += d.amount;
      k.stats.tasks++;
      log(k, { t: now, who: 'parent', type: 'task', amount: d.amount, pot: 'unalloc', note: d.name });
      checkBadges(k, now);
    }
    return null;
  }

  // --- Badges ---
  var BADGES = [
    { id: 'split1', icon: '🫙', test: function (k) { return k.stats.splits >= 1; } },
    { id: 'interest1', icon: '💧', test: function (k) { return k.history.some(function (h) { return h.type === 'interest'; }); } },
    { id: 'give1', icon: '💝', test: function (k) { return k.stats.gives >= 1; } },
    { id: 'buy1', icon: '🛍️', test: function (k) { return k.stats.buys >= 1; } },
    { id: 'keep4', icon: '🌱', test: function (k, now) { return saveTotal(k) > 0 && now - k.lastSaveOut >= 28 * DAY; } },
    { id: 'keep12', icon: '🌳', test: function (k, now) { return saveTotal(k) > 0 && now - k.lastSaveOut >= 84 * DAY; } },
    { id: 'save10', icon: '🥉', test: function (k) { return saveTotal(k) >= 1000; } },
    { id: 'save50', icon: '🥈', test: function (k) { return saveTotal(k) >= 5000; } },
    { id: 'save100', icon: '🥇', test: function (k) { return saveTotal(k) >= 10000; } },
    { id: 'tasks10', icon: '💪', test: function (k) { return k.stats.tasks >= 10; } },
    { id: 'give3', icon: '🌟', test: function (k) { return k.stats.gives >= 3; } }
  ];
  function checkBadges(k, now) {
    var fresh = [];
    BADGES.forEach(function (b) {
      if (!k.badges[b.id] && b.test(k, now)) {
        k.badges[b.id] = now; fresh.push(b.id);
        log(k, { t: now, who: 'app', type: 'badge', amount: 0, note: b.id });
      }
    });
    return fresh;
  }

  // --- Export / import ---
  function exportJSON(state) { return JSON.stringify({ app: 'les-3-pots', exported: Date.now(), state: state }); }
  function importJSON(text) {
    var o = JSON.parse(text);
    if (!o || o.app !== 'les-3-pots' || !o.state || !Array.isArray(o.state.kids)) throw new Error('bad');
    return o.state;
  }

  function makeRecovery() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    var arr = new Uint32Array(8);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(arr);
    else for (var i = 0; i < 8; i++) arr[i] = Math.floor(Math.random() * 1e9);
    for (var j = 0; j < 8; j++) out += chars[arr[j] % chars.length];
    return out.slice(0, 4) + '-' + out.slice(4);
  }

  root.Pots = {
    DAY: DAY, POTS: POTS, BADGES: BADGES,
    uid: uid, hash: hash, newState: newState, newKid: newKid,
    saveTotal: saveTotal, potValue: potValue, totalOf: totalOf, ageAt: ageAt,
    nextPayAfter: nextPayAfter, payWeek: payWeek,
    tick: tick, tickAll: tickAll,
    checkSplit: checkSplit, doSplit: doSplit,
    checkMove: checkMove, maxMove: maxMove, doMove: doMove,
    request: request, decideRequest: decideRequest,
    parentCredit: parentCredit, parentSet: parentSet, choreBonus: choreBonus,
    taskDone: taskDone, decideTask: decideTask,
    checkBadges: checkBadges, exportJSON: exportJSON, importJSON: importJSON,
    makeRecovery: makeRecovery
  };
})(typeof window !== 'undefined' ? window : globalThis);
