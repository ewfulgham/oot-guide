/* OoT Remake 100% tracker — plain JS, no build step. Data lives in data.json. */
(function () {
  'use strict';

  var STORE_KEY = 'oot-remake-100-v1';
  var DEFAULT_SETTINGS = { theme: 'dark', spoilers: false, age: 'all', area: '', remaining: false, tab: 'home' };

  var DATA = null;
  var byId = {};          // id -> entry or chapter
  var primaryCat = {};    // id -> category id where it's defined
  var catIds = {};        // catId -> [ids] counted toward progress
  var groupIds = {};      // groupId -> [ids]
  var chapterIds = {};    // chapterId -> collect ids (counted ones)
  var allIds = [];        // unique counted ids (overall %)
  var storageOK = true;
  var query = '';

  var state = loadState();

  // ---------- storage (always wrapped: Private Browsing / blocked storage can throw) ----------
  function loadState() {
    var s = { checked: {}, open: {}, revealed: {}, settings: Object.assign({}, DEFAULT_SETTINGS) };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          if (p.checked && typeof p.checked === 'object') s.checked = p.checked;
          if (p.open && typeof p.open === 'object') s.open = p.open;
          if (p.settings && typeof p.settings === 'object') Object.assign(s.settings, p.settings);
        }
      }
    } catch (e) { storageOK = false; }
    return s;
  }
  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, checked: state.checked, open: state.open, settings: state.settings }));
      storageOK = true;
    } catch (e) {
      storageOK = false;
    }
    var b = document.getElementById('storageBanner');
    if (b) b.hidden = storageOK;
  }

  // ---------- helpers ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function isChecked(id) { return !!state.checked[id]; }
  function counted(e) { return e && !e.info && e.count !== false; }
  function pct(done, total) { return total ? Math.round((done / total) * 100) : 0; }
  function tally(ids) {
    var d = 0;
    for (var i = 0; i < ids.length; i++) if (state.checked[ids[i]]) d++;
    return { done: d, total: ids.length };
  }
  function srcLabel(key) {
    if (key === 'respec') return 'Respec';
    if (key.indexOf('gtm') === 0) return 'Gamertag Mythras';
    if (key.indexOf('vgc') === 0) return 'VGC';
    if (key === 'remakeguide') return 'remakeguide.com';
    return key;
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  var CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>';
  var CHEV_SVG = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
  var AGE_LABEL = { child: 'Child', adult: 'Adult', either: 'Either age', both: 'Child + Adult' };

  // ---------- data indexing ----------
  function indexData(data) {
    DATA = data;
    var seen = {};
    data.categories.forEach(function (cat) {
      var ids = [];
      if (cat.walk) {
        cat.walk.forEach(function (ch) {
          byId[ch.id] = ch; primaryCat[ch.id] = cat.id; ch._chapter = true;
          ids.push(ch.id);
        });
      }
      (cat.groups || []).forEach(function (g) {
        var gids = [];
        g.entries.forEach(function (x) {
          if (x.ref || x.info) return;
          byId[x.id] = x; primaryCat[x.id] = cat.id;
        });
        g._gids = gids;
      });
      catIds[cat.id] = ids;
    });
    // second pass: resolve refs now that every entry is indexed
    data.categories.forEach(function (cat) {
      (cat.groups || []).forEach(function (g) {
        var gids = [];
        g.entries.forEach(function (x) {
          var e = x.ref ? byId[x.ref] : x;
          if (counted(e)) { gids.push(e.id); catIds[cat.id].push(e.id); }
        });
        groupIds[g.id] = gids;
      });
      if (cat.walk) cat.walk.forEach(function (ch) {
        chapterIds[ch.id] = ch.collect.filter(function (id) { return counted(byId[id]); });
      });
      catIds[cat.id] = uniq(catIds[cat.id]);
    });
    Object.keys(catIds).forEach(function (c) { catIds[c].forEach(function (id) { seen[id] = 1; }); });
    allIds = Object.keys(seen);
  }
  function uniq(a) { var s = {}, o = []; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function catById(id) { return DATA.categories.filter(function (c) { return c.id === id; })[0]; }

  // ---------- filters ----------
  function matchesAge(e) {
    var a = state.settings.age;
    if (a === 'all' || !e.age) return true;
    if (e.age === 'either' || e.age === 'both') return true;
    return e.age === a;
  }
  function matchesArea(e) {
    var ar = state.settings.area;
    if (!ar) return true;
    if (e.area === ar) return true;
    if (e._chapter) return e.collect.some(function (id) { return byId[id] && byId[id].area === ar; });
    return false;
  }
  function matchesRemaining(e) {
    if (!state.settings.remaining) return true;
    if (e.info) return false;
    return !isChecked(e.id);
  }
  function terms() { return query.toLowerCase().split(/\s+/).filter(Boolean); }
  function haystack(e) {
    return [e.name, e.how, e.area, e.needs, e.conflict, (e.gets || []).join(' '), (e.tags || []).join(' '), e.time]
      .filter(Boolean).join(' ').toLowerCase();
  }
  function matchesQuery(e) {
    var t = terms(); if (!t.length) return true;
    var h = haystack(e);
    return t.every(function (w) { return h.indexOf(w) !== -1; });
  }
  function visible(e) { return matchesAge(e) && matchesArea(e) && matchesRemaining(e); }
  function activeFilterCount() {
    var s = state.settings, n = 0;
    if (s.age !== 'all') n++; if (s.area) n++; if (s.remaining) n++;
    return n;
  }
  function hl(text) {
    text = String(text == null ? '' : text);
    var t = terms();
    if (!t.length) return esc(text);
    var lower = text.toLowerCase(), on = [];
    for (var k = 0; k < text.length; k++) on.push(false);
    t.forEach(function (w) {
      var i = lower.indexOf(w);
      while (i !== -1) { for (var j = i; j < i + w.length; j++) on[j] = true; i = lower.indexOf(w, i + w.length); }
    });
    var out = '', run = false;
    for (var n = 0; n < text.length; n++) {
      if (on[n] && !run) { out += '<mark>'; run = true; }
      if (!on[n] && run) { out += '</mark>'; run = false; }
      out += esc(text.charAt(n));
    }
    return out + (run ? '</mark>' : '');
  }

  // ---------- rendering pieces ----------
  function checkBtn(id, label) {
    var on = isChecked(id);
    return '<button type="button" class="check" role="checkbox" data-toggle="' + esc(id) + '" aria-checked="' + on +
      '" aria-label="' + esc((on ? 'Done: ' : 'Mark done: ') + label) + '"><span class="box">' + CHECK_SVG + '</span></button>';
  }
  function chipsFor(e, showArea) {
    var c = [];
    if (e.age) c.push('<span class="chip ' + e.age + '">' + AGE_LABEL[e.age] + '</span>');
    if (e.time === 'night') c.push('<span class="chip night">☾ Night</span>');
    if (e.time === 'day') c.push('<span class="chip day">☀ Day</span>');
    (e.tags || []).forEach(function (t) {
      var label = { 'new': 'New', 'moved': 'Moved', 'moved?': 'Moved?', 'changed': 'Changed' }[t] || t;
      c.push('<span class="chip ' + esc(t) + '">' + esc(label) + '</span>');
    });
    if (e.status === 'unverified') c.push('<span class="chip warn">Unverified</span>');
    if (showArea && e.area) c.push('<span class="chip area">' + esc(e.area) + '</span>');
    return c.length ? '<div class="chips">' + c.join('') + '</div>' : '';
  }
  function srcLinks(src) {
    var seen = {};
    return (src || []).map(function (k) {
      var s = DATA.sources[k]; if (!s) return '';
      var label = srcLabel(k);
      var key = label + s.url; if (seen[key]) return ''; seen[key] = 1;
      return '<a href="' + esc(s.url) + '" target="_blank" rel="noopener" title="' + esc(s.name) + '">' + esc(label) + '</a>';
    }).filter(Boolean).join(' · ');
  }
  function moreBox(e) {
    if (e.conflict) {
      return '<details class="more conflict"><summary>⚠ Sources differ</summary><p>' + hl(e.conflict) +
        '</p><p class="src-links">Sources: ' + srcLinks(e.src) + '</p></details>';
    }
    return '<details class="more"><summary>Sources</summary><p class="src-links">' + srcLinks(e.src) + '</p></details>';
  }
  function spoilerBox(text, key) {
    var open = state.revealed[key];
    return '<button type="button" class="spoiler' + (open ? ' revealed' : '') + '" data-spoiler="' + esc(key) + '" aria-expanded="' + !!open + '">' +
      '<span class="spoiler-label">Solution <span class="tap-hint">— tap to ' + (open ? 'hide' : 'reveal') + '</span></span>' +
      '<span class="spoiler-text"' + (open ? '' : ' aria-hidden="true"') + '>' + esc(text) + '</span></button>';
  }
  function entryHTML(e, opts) {
    opts = opts || {};
    if (e.info) {
      return '<div class="info-entry"><div class="entry-title">' + hl(e.name) + '</div>' + chipsFor(e, false) +
        '<p class="how">' + hl(e.how) + '</p>' + moreBox(e) + '</div>';
    }
    var done = isChecked(e.id);
    var tag = opts.catTag ? '<div class="cat-tag">' + esc(opts.catTag) + '</div>' : '';
    return '<div class="entry' + (done ? ' done' : '') + '" data-id="' + esc(e.id) + '">' +
      (e.count === false ? '<span class="check" aria-hidden="true"></span>' : checkBtn(e.id, e.name)) +
      '<div class="entry-body">' + tag +
      '<div class="entry-title">' + hl(e.name) + '</div>' +
      chipsFor(e, opts.showArea !== false) +
      '<p class="how">' + hl(e.how) + '</p>' +
      (e.needs ? '<p class="needs"><b>Needs:</b> ' + hl(e.needs) + '</p>' : '') +
      (e.spoiler ? spoilerBox(e.spoiler, e.id) : '') +
      moreBox(e) +
      '</div></div>';
  }
  function progressHTML(key, t) {
    return '<div class="progress"><div class="progress-bar"><span data-progress-bar="' + esc(key) + '" style="width:' + pct(t.done, t.total) + '%"></span></div>' +
      '<span class="progress-count" data-progress-count="' + esc(key) + '">' + t.done + ' / ' + t.total + '</span></div>';
  }
  function sourcesBox(cat) {
    return '<details class="sources-box"><summary>Sources for this section</summary><ul>' +
      cat.src.map(function (k) {
        var s = DATA.sources[k];
        return s ? '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a></li>' : '';
      }).join('') + '</ul></details>';
  }

  // ---------- views ----------
  function render() {
    var app = $('#app');
    updateChrome();
    if (query.trim()) { app.innerHTML = renderSearch(); finishRender(); return; }
    var tab = state.settings.tab;
    var html;
    if (tab === 'home') html = renderHome();
    else if (tab === 'info') html = renderInfo();
    else {
      var cat = catById(tab);
      if (!cat) { state.settings.tab = 'home'; html = renderHome(); }
      else html = cat.walk ? renderWalk(cat) : renderCategory(cat);
    }
    app.innerHTML = html;
    finishRender();
  }
  function finishRender() {
    updateProgress();
    if (state.settings.tab === 'info' && !query.trim()) wireInfo();
  }

  function renderHome() {
    var t = tally(allIds);
    var walk = DATA.categories.filter(function (c) { return c.walk; })[0];
    var next = walk ? walk.walk.filter(function (ch) { return !isChecked(ch.id); })[0] : null;
    var h = '<section class="hero"><div class="hero-top"><h1>Overall</h1><span class="hero-pct" data-progress-pct="overall">' + pct(t.done, t.total) + '%</span></div>' +
      progressHTML('overall', t) +
      '<p class="muted small">Every checklist item across all sections, counted once. Built from Switch 2 remake sources only.</p></section>';
    if (next) {
      var n = walk.walk.indexOf(next) + 1;
      h += '<button type="button" class="next-card" data-goto-chapter="' + esc(next.id) + '"><div class="label">Next in the walkthrough</div>' +
        '<div class="title">' + n + '. ' + esc(next.name) + '</div><div class="muted small">' + esc(AGE_LABEL[next.age]) + ' · ' + esc(next.area) + '</div></button>';
    }
    h += '<div class="cat-grid">';
    DATA.categories.forEach(function (c) {
      var ct = tally(catIds[c.id]);
      h += '<button type="button" class="cat-card' + (ct.done === ct.total && ct.total ? ' complete' : '') + '" data-tab="' + c.id + '">' +
        '<span class="cat-icon" aria-hidden="true">' + c.icon + '</span><span class="cat-title">' + esc(c.title) + '</span>' +
        progressHTML('cat:' + c.id, ct) + '</button>';
    });
    h += '<button type="button" class="cat-card" data-tab="info"><span class="cat-icon" aria-hidden="true">ℹ️</span><span class="cat-title">Info, backup &amp; sources</span><span class="muted small">Unverified list, export/import, settings</span></button>';
    h += '</div>';
    return h;
  }

  function renderCategory(cat) {
    var h = '<div class="view-head"><h1><span aria-hidden="true">' + cat.icon + '</span>' + esc(cat.title) + '</h1>' +
      '<p class="intro">' + esc(cat.intro) + '</p>' + progressHTML('cat:' + cat.id, tally(catIds[cat.id])) + sourcesBox(cat) + '</div>';
    var shown = 0;
    cat.groups.forEach(function (g) {
      var entries = g.entries.map(function (x) { return x.ref ? byId[x.ref] : x; }).filter(visible);
      if (!entries.length) return;
      shown++;
      var gt = tally(groupIds[g.id]);
      var key = cat.id + ':' + g.id;
      var open = state.open[key] !== undefined ? state.open[key] : cat.groups.length <= 2;
      var filtering = activeFilterCount() > 0;
      h += '<details class="group' + (gt.total && gt.done === gt.total ? ' complete' : '') + '" data-group="' + esc(g.id) + '" data-open-key="' + esc(key) + '"' + ((open || filtering) ? ' open' : '') + '>' +
        '<summary><div class="sum-row"><div class="group-title"><h2>' + esc(g.title) + '</h2>' +
        (gt.total ? '<div class="group-meta"><div class="progress-bar"><span data-progress-bar="group:' + esc(g.id) + '" style="width:' + pct(gt.done, gt.total) + '%"></span></div>' +
          '<span class="progress-count" data-progress-count="group:' + esc(g.id) + '">' + gt.done + ' / ' + gt.total + '</span></div>' : '') +
        '</div>' + CHEV_SVG + '</div></summary><div class="group-body">' +
        entries.map(function (e) { return entryHTML(e, { showArea: true }); }).join('') + '</div></details>';
    });
    if (!shown) h += '<p class="empty">Nothing matches the current filters. ' + (state.settings.remaining ? 'You may have finished everything here!' : '') + '</p>';
    return h;
  }

  function renderWalk(cat) {
    var h = '<div class="view-head"><h1><span aria-hidden="true">' + cat.icon + '</span>' + esc(cat.title) + '</h1>' +
      '<p class="intro">' + esc(cat.intro) + ' Tick a chapter when you finish it.</p>' +
      progressHTML('cat:' + cat.id, tally(catIds[cat.id])) + sourcesBox(cat) + '</div>';
    var shown = 0;
    cat.walk.forEach(function (ch, i) {
      if (!visible(ch)) return;
      shown++;
      h += chapterHTML(ch, i + 1);
    });
    if (!shown) h += '<p class="empty">No chapters match the current filters.</p>';
    return h;
  }
  function chapterHTML(ch, n) {
    var ct = tally(chapterIds[ch.id]);
    var key = 'walk:' + ch.id;
    var open = !!state.open[key];
    var done = isChecked(ch.id);
    var items = ch.collect.map(function (id) { return byId[id]; }).filter(function (e) {
      return e && matchesAge(e) && (!state.settings.remaining || !isChecked(e.id));
    });
    return '<details class="chapter' + (done ? ' done' : '') + (ct.total && ct.done === ct.total ? ' complete' : '') + '" id="ch-' + esc(ch.id) + '" data-open-key="' + esc(key) + '"' + (open ? ' open' : '') + '>' +
      '<summary><div class="sum-row">' + checkBtn(ch.id, 'chapter ' + n + ', ' + ch.name) +
      '<div class="ch-head"><span class="ch-num">' + n + '</span><span class="ch-title">' + hl(ch.name) + '</span>' +
      '<span class="ch-sub">' + esc(AGE_LABEL[ch.age]) + ' · <span data-progress-count="ch:' + esc(ch.id) + '">' + ct.done + ' / ' + ct.total + '</span> collected</span></div>' + CHEV_SVG + '</div></summary>' +
      '<div class="ch-body">' + chipsFor(ch, true) +
      '<p class="how">' + hl(ch.how) + '</p>' +
      (ch.needs ? '<p class="needs"><b>Needs:</b> ' + esc(ch.needs) + '</p>' : '') +
      (ch.gets && ch.gets.length ? '<div class="gets"><span class="label">You get</span>' + ch.gets.map(function (g) { return '<span class="item">' + hl(g) + '</span>'; }).join('') + '</div>' : '') +
      (ch.spoiler ? spoilerBox(ch.spoiler, ch.id) : '') +
      (items.length ? '<h3 class="collect-head">Collect here</h3><div class="collect">' +
        items.map(function (e) { return entryHTML(e, { showArea: e.area !== ch.area, catTag: catById(primaryCat[e.id]).short }); }).join('') + '</div>' : '') +
      '<div class="more"><span class="src-links">Sources: ' + srcLinks(ch.src) + '</span></div>' +
      '</div></details>';
  }

  function renderSearch() {
    var h = '<div class="view-head"><h1>Search</h1><p class="intro">Results for “' + esc(query.trim()) + '”' +
      (activeFilterCount() ? ' (filters on)' : '') + '</p></div>';
    var total = 0;
    DATA.categories.forEach(function (cat) {
      var list = [];
      if (cat.walk) list = cat.walk.filter(function (ch) { return visible(ch) && matchesQuery(ch); });
      else cat.groups.forEach(function (g) {
        g.entries.forEach(function (x) {
          if (x.ref) return; // shown where it's defined
          if (visible(x) && matchesQuery(x)) list.push(x);
        });
      });
      if (!list.length) return;
      total += list.length;
      h += '<h2 class="result-cat"><span aria-hidden="true">' + cat.icon + '</span>' + esc(cat.title) + ' <span>(' + list.length + ')</span></h2>';
      if (cat.walk) h += list.map(function (ch) { return chapterHTML(ch, cat.walk.indexOf(ch) + 1); }).join('');
      else h += '<div class="results">' + list.map(function (e) { return entryHTML(e, { showArea: true }); }).join('') + '</div>';
    });
    if (!total) h += '<p class="empty">No matches. Try fewer words, or check the filters.</p>';
    return h;
  }

  function renderInfo() {
    var unverified = [], conflicts = [];
    Object.keys(byId).forEach(function (id) {
      var e = byId[id];
      if (e.status === 'unverified') unverified.push(e);
      else if (e.conflict) conflicts.push(e);
    });
    DATA.categories.forEach(function (c) { (c.groups || []).forEach(function (g) { g.entries.forEach(function (x) { if (x.info && x.conflict) conflicts.push(x); }); }); });
    function li(e) {
      var cat = catById(primaryCat[e.id] || 'new');
      return '<li><span class="where">' + esc(cat ? cat.title : '') + (e.area ? ' · ' + esc(e.area) : '') + '</span><br><b>' + esc(e.name) + '</b>' +
        (e.conflict ? '<br>' + esc(e.conflict) : '') + '<br><span class="muted">Sources: ' + srcLinks(e.src) + '</span></li>';
    }
    var t = tally(allIds);
    return '<div class="view-head"><h1><span aria-hidden="true">ℹ️</span>Info, backup &amp; sources</h1></div>' +

      '<section class="card"><h2>Settings</h2>' +
      '<div class="setting"><span>Light mode</span><label class="switch"><input type="checkbox" id="setLight"' + (state.settings.theme === 'light' ? ' checked' : '') + '><span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span><span class="visually-hidden">Light mode</span></label></div>' +
      '<div class="setting"><span>Always show solutions<br><span class="muted small">Otherwise boss & puzzle solutions stay blurred until tapped.</span></span><label class="switch"><input type="checkbox" id="setSpoilers"' + (state.settings.spoilers ? ' checked' : '') + '><span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span><span class="visually-hidden">Always show solutions</span></label></div>' +
      '</section>' +

      '<section class="card"><h2>Backup your progress</h2>' +
      '<p class="muted small">Progress is saved on this device only (' + t.done + ' of ' + t.total + ' ticked). Export a file now and then, especially before clearing Safari data.</p>' +
      '<div class="btn-row"><button type="button" class="btn primary" id="exportBtn">Export file</button>' +
      '<label class="btn" for="importFile">Import file</label><input type="file" id="importFile" accept="application/json,.json" class="visually-hidden"></div>' +
      '<details class="more"><summary>Copy / paste backup instead</summary>' +
      '<p class="small muted">Useful if file downloads don\'t work in Home Screen mode.</p>' +
      '<textarea id="backupText" spellcheck="false" aria-label="Backup text"></textarea>' +
      '<div class="btn-row"><button type="button" class="btn" id="copyBackup">Copy my backup</button><button type="button" class="btn" id="loadBackup">Load pasted backup</button></div></details>' +
      '<div class="btn-row"><button type="button" class="btn danger" id="resetAll">Reset all progress</button></div>' +
      '</section>' +

      '<section class="card"><h2>Add to Home Screen (iPhone)</h2><ol class="steps">' +
      '<li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (square with an arrow).</li>' +
      '<li>Scroll and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>' +
      '<li>Open it once while online; after that it works offline.</li></ol></section>' +

      '<section class="card"><h2>Unverified (' + unverified.length + ')</h2>' +
      '<p class="muted small">Only one source could be found, so these are flagged rather than filled in from the N64 game.</p>' +
      '<ul class="report-list">' + unverified.map(li).join('') + '</ul></section>' +

      '<section class="card"><h2>Where sources disagree (' + conflicts.length + ')</h2>' +
      '<p class="muted small">The location is confirmed, but a detail (score, size, time of day, route) differs between guides.</p>' +
      '<details class="more"><summary>Show all ' + conflicts.length + '</summary><ul class="report-list">' + conflicts.map(li).join('') + '</ul></details></section>' +

      '<section class="card"><h2>All sources</h2><ul class="report-list">' +
      Object.keys(DATA.sources).map(function (k) { var s = DATA.sources[k]; return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.name) + '</a></li>'; }).join('') +
      '</ul><p class="muted small">Gamertag Mythras\'s Skulltula and Heart lists are compiled from Game8, Nintendo Life, VGC and Zelda Wiki. Data updated ' + esc(DATA.meta.dataUpdated) + '.</p></section>' +

      '<section class="card"><h2>About</h2><p class="small muted">Unofficial fan-made checklist for The Legend of Zelda: Ocarina of Time on Nintendo Switch 2 (2026). Not affiliated with Nintendo. ' + esc(DATA.meta.note) + '</p></section>';
  }

  // ---------- info wiring ----------
  function backupObject() {
    return { app: 'oot-remake-100', version: 1, exportedAt: new Date().toISOString(),
      checked: Object.keys(state.checked).filter(function (k) { return state.checked[k]; }) };
  }
  function applyBackup(obj) {
    if (!obj || obj.app !== 'oot-remake-100' || !Array.isArray(obj.checked)) throw new Error('Not a backup from this app.');
    var known = obj.checked.filter(function (id) { return typeof id === 'string' && byId[id]; });
    var next = {};
    known.forEach(function (id) { next[id] = 1; });
    state.checked = next;
    saveState();
    render();
    toast('Restored ' + known.length + ' ticked items.');
  }
  function wireInfo() {
    var setLight = $('#setLight');
    if (setLight) setLight.addEventListener('change', function () { setTheme(setLight.checked ? 'light' : 'dark'); });
    var setSp = $('#setSpoilers');
    if (setSp) setSp.addEventListener('change', function () {
      state.settings.spoilers = setSp.checked; saveState(); applySpoilerSetting();
    });
    $('#exportBtn').addEventListener('click', exportFile);
    $('#importFile').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var obj = JSON.parse(r.result);
          if (!confirm('Replace your current progress with this backup?')) return;
          applyBackup(obj);
        } catch (e) { alert('Could not import: ' + e.message); }
      };
      r.readAsText(f);
      ev.target.value = '';
    });
    $('#copyBackup').addEventListener('click', function () {
      var txt = JSON.stringify(backupObject());
      var ta = $('#backupText'); ta.value = txt; ta.select();
      var done = function () { toast('Backup copied. Paste it into Notes to keep it.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { document.execCommand('copy'); done(); });
      else { try { document.execCommand('copy'); } catch (e) {} done(); }
    });
    $('#loadBackup').addEventListener('click', function () {
      var txt = $('#backupText').value.trim();
      if (!txt) { toast('Paste a backup into the box first.'); return; }
      try {
        var obj = JSON.parse(txt);
        if (!confirm('Replace your current progress with this backup?')) return;
        applyBackup(obj);
      } catch (e) { alert('Could not load: ' + e.message); }
    });
    $('#resetAll').addEventListener('click', function () {
      if (!confirm('Untick everything? Export a backup first if you might want it back.')) return;
      if (!confirm('Really reset all progress?')) return;
      state.checked = {}; saveState(); render(); toast('Progress reset.');
    });
  }
  function exportFile() {
    var obj = backupObject();
    var name = 'oot-remake-progress-' + obj.exportedAt.slice(0, 10) + '.json';
    var blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
    try {
      var file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share({ files: [file], title: 'OoT progress backup' }).catch(function (e) {
          if (e && e.name !== 'AbortError') download(blob, name);
        });
        return;
      }
    } catch (e) { /* fall through to download */ }
    download(blob, name);
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    toast('Backup saved as ' + name);
  }

  // ---------- chrome: tabs, filters, progress ----------
  function buildTabs() {
    var tabs = [{ id: 'home', short: 'Home', icon: '🏠' }].concat(DATA.categories).concat([{ id: 'info', short: 'Info', icon: 'ℹ️' }]);
    $('#tabbar').innerHTML = tabs.map(function (t) {
      return '<button type="button" class="tab" data-tab="' + t.id + '"><span class="t-icon" aria-hidden="true">' + t.icon + '</span>' + esc(t.short) +
        (catIds[t.id] ? '<span class="t-pct" data-progress-pct="cat:' + t.id + '"></span>' : '') + '</button>';
    }).join('');
  }
  function buildAreaSelect() {
    var used = {};
    Object.keys(byId).forEach(function (id) { if (byId[id].area) used[byId[id].area] = 1; });
    var sel = $('#areaSelect');
    sel.innerHTML = '<option value="">All areas</option>' + DATA.areas.filter(function (a) { return used[a]; })
      .map(function (a) { return '<option value="' + esc(a) + '">' + esc(a) + '</option>'; }).join('');
    sel.value = state.settings.area || '';
  }
  function updateChrome() {
    var tab = query.trim() ? null : state.settings.tab;
    $all('.tab').forEach(function (b) {
      if (b.getAttribute('data-tab') === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $all('.seg button').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-age') === state.settings.age)); });
    $('#remainingToggle').checked = !!state.settings.remaining;
    $('#areaSelect').value = state.settings.area || '';
    var n = activeFilterCount(), badge = $('#filterBadge');
    badge.textContent = n; badge.hidden = !n;
    $('#clearSearch').hidden = !query;
    applySpoilerSetting();
  }
  function applySpoilerSetting() { document.body.classList.toggle('show-spoilers', !!state.settings.spoilers); }
  function progressFor(key) {
    if (key === 'overall') return tally(allIds);
    var i = key.indexOf(':'), kind = key.slice(0, i), id = key.slice(i + 1);
    if (kind === 'cat') return tally(catIds[id] || []);
    if (kind === 'group') return tally(groupIds[id] || []);
    if (kind === 'ch') return tally(chapterIds[id] || []);
    return { done: 0, total: 0 };
  }
  function updateProgress() {
    var cache = {};
    function get(k) { return cache[k] || (cache[k] = progressFor(k)); }
    $all('[data-progress-bar]').forEach(function (el) { var t = get(el.getAttribute('data-progress-bar')); el.style.width = pct(t.done, t.total) + '%'; });
    $all('[data-progress-count]').forEach(function (el) { var t = get(el.getAttribute('data-progress-count')); el.textContent = t.done + ' / ' + t.total; });
    $all('[data-progress-pct]').forEach(function (el) { var t = get(el.getAttribute('data-progress-pct')); el.textContent = pct(t.done, t.total) + '%'; });
    $all('details.group[data-group]').forEach(function (el) {
      var t = get('group:' + el.getAttribute('data-group')); el.classList.toggle('complete', t.total > 0 && t.done === t.total);
    });
    $all('details.chapter').forEach(function (el) {
      var id = el.id.slice(3), t = get('ch:' + id);
      el.classList.toggle('complete', t.total > 0 && t.done === t.total);
      el.classList.toggle('done', isChecked(id));
    });
    var o = get('overall');
    $('#overallPill').setAttribute('aria-label', 'Overall ' + pct(o.done, o.total) + '% complete, ' + o.done + ' of ' + o.total);
  }

  function toggle(id) {
    if (state.checked[id]) delete state.checked[id]; else state.checked[id] = 1;
    saveState();
    var on = isChecked(id), e = byId[id];
    $all('[data-toggle="' + cssEsc(id) + '"]').forEach(function (b) {
      b.setAttribute('aria-checked', String(on));
      b.setAttribute('aria-label', (on ? 'Done: ' : 'Mark done: ') + (e ? e.name : id));
    });
    $all('.entry[data-id="' + cssEsc(id) + '"]').forEach(function (r) { r.classList.toggle('done', on); });
    updateProgress();
    if (on && navigator.vibrate) { try { navigator.vibrate(8); } catch (err) {} }
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/"/g, '\\"'); }

  function setTab(tab) {
    if (query) { query = ''; $('#searchInput').value = ''; }
    state.settings.tab = tab; saveState(); render();
    window.scrollTo(0, 0);
    var t = $('.tab[data-tab="' + tab + '"]');
    if (t && t.scrollIntoView) t.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function setTheme(theme) {
    state.settings.theme = theme; saveState();
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#ece4cd' : '#0f2018');
    $('#themeBtn').setAttribute('aria-label', theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
    var sl = $('#setLight'); if (sl) sl.checked = theme === 'light';
  }

  // ---------- events ----------
  function wire() {
    document.addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-toggle]');
      if (t) { ev.preventDefault(); ev.stopPropagation(); toggle(t.getAttribute('data-toggle')); return; }
      var sp = ev.target.closest('[data-spoiler]');
      if (sp) {
        var k = sp.getAttribute('data-spoiler'), open = !state.revealed[k];
        state.revealed[k] = open;
        sp.classList.toggle('revealed', open);
        sp.setAttribute('aria-expanded', String(open));
        var txt = sp.querySelector('.spoiler-text'); if (open) txt.removeAttribute('aria-hidden'); else txt.setAttribute('aria-hidden', 'true');
        var hint = sp.querySelector('.tap-hint'); if (hint) hint.textContent = '— tap to ' + (open ? 'hide' : 'reveal');
        return;
      }
      var tab = ev.target.closest('[data-tab]');
      if (tab) { setTab(tab.getAttribute('data-tab')); return; }
      var go = ev.target.closest('[data-goto-chapter]');
      if (go) {
        var id = go.getAttribute('data-goto-chapter');
        state.open['walk:' + id] = true;
        setTab('walk');
        var el = document.getElementById('ch-' + id);
        if (el) { el.open = true; el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -150); }
      }
    });
    // remember open/closed sections
    document.addEventListener('toggle', function (ev) {
      var d = ev.target;
      if (!d.matches || !d.matches('details[data-open-key]')) return;
      state.open[d.getAttribute('data-open-key')] = d.open; saveState();
    }, true);

    $('#brandBtn').addEventListener('click', function () { setTab('home'); });
    $('#themeBtn').addEventListener('click', function () { setTheme(state.settings.theme === 'light' ? 'dark' : 'light'); });

    var input = $('#searchInput'), timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { query = input.value; render(); window.scrollTo(0, 0); }, 150);
    });
    $('#clearSearch').addEventListener('click', function () { input.value = ''; query = ''; render(); input.focus(); });

    var fb = $('#filterBtn'), fp = $('#filterPanel');
    var openedAt = 0;
    fb.addEventListener('click', function () {
      var open = fp.hidden; fp.hidden = !open; fb.setAttribute('aria-expanded', String(open));
      openedAt = window.scrollY;
    });
    window.addEventListener('scroll', function () {
      if (!fp.hidden && Math.abs(window.scrollY - openedAt) > 160) { fp.hidden = true; fb.setAttribute('aria-expanded', 'false'); }
    }, { passive: true });
    $all('.seg button').forEach(function (b) {
      b.addEventListener('click', function () { state.settings.age = b.getAttribute('data-age'); saveState(); render(); });
    });
    $('#areaSelect').addEventListener('change', function (ev) { state.settings.area = ev.target.value; saveState(); render(); });
    $('#remainingToggle').addEventListener('change', function (ev) { state.settings.remaining = ev.target.checked; saveState(); render(); });
    $('#resetFilters').addEventListener('click', function () {
      state.settings.age = 'all'; state.settings.area = ''; state.settings.remaining = false; saveState(); render();
    });
  }

  // ---------- boot ----------
  function boot() {
    setTheme(state.settings.theme === 'light' ? 'light' : 'dark');
    if (!storageOK) $('#storageBanner').hidden = false;
    fetch('data.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function () { return caches && caches.match ? caches.match('data.json').then(function (r) { if (!r) throw new Error('offline'); return r.json(); }) : Promise.reject(); })
      .then(function (data) {
        indexData(data);
        buildTabs();
        buildAreaSelect();
        wire();
        render();
        var at = document.querySelector('.tab[aria-current="page"]');
        if (at && at.scrollIntoView) at.scrollIntoView({ inline: 'center', block: 'nearest' });
      })
      .catch(function (err) {
        $('#app').innerHTML = '<div class="card"><h2>Couldn\'t load the guide data</h2><p class="muted">Check your connection and reload. (' + esc(err && err.message) + ')</p>' +
          '<p class="muted small">If you opened index.html straight from your files, host it (see README) — browsers block loading data.json from a local file.</p></div>';
      });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }
  boot();
})();
