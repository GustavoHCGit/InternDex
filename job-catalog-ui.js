(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var selected = [], free = [], jobs = [], categories = {}, activeCategory = 'all', highlighted = -1, staged = [];
  window.selectedJobTitles = selected;
  window.freeJobTitles = free;
  function lang() { return window.LANG === 'en' ? 'en' : 'pt'; }
  function label(job) { return job[lang()]; }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase(); }
  function countMessage(n) { return lang() === 'en' ? n + ' of 5 selected' : n + ' de 5 selecionados'; }
  function save() {
    try { localStorage.setItem(window.LS_F || 'radar-filtros-v1', JSON.stringify(window.lerFiltros())); } catch (_) {}
    if (window.showVPrompt) window.showVPrompt();
  }
  function renderChips() {
    var root = $('#vf-cargo-chips'); if (!root) return;
    root.textContent = '';
    selected.forEach(function (j) { addChip(label(j), function () { selected.splice(selected.indexOf(j), 1); renderChips(); save(); }); });
    free.forEach(function (t) { addChip(t, function () { free.splice(free.indexOf(t), 1); renderChips(); save(); }); });
    function addChip(text, remove) {
      var chip = document.createElement('span'); chip.className = 'vf-job-chip';
      var name = document.createElement('span'); name.textContent = text;
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', lang() === 'en' ? 'Remove ' + text : 'Remover ' + text); b.textContent = '×'; b.addEventListener('click', remove);
      chip.append(name, b); root.appendChild(chip);
    }
    $('#vf-cargo-limit').textContent = (selected.length + free.length >= 5) ? (lang() === 'en' ? 'Maximum of 5 job titles reached.' : 'Limite de 5 cargos atingido.') : '';
  }
  function addJob(job) {
    if (!job || selected.some(function (x) { return x.id === job.id; }) || selected.length + free.length >= 5) return false;
    selected.push(job); renderChips(); save(); return true;
  }
  function addFree(value) {
    var t = String(value || '').trim(); if (!t || selected.length + free.length >= 5 || free.some(function (x) { return norm(x) === norm(t); })) return false;
    var match = jobs.find(function (j) { return [j.pt, j.en].concat(j.synonyms || []).some(function (x) { return norm(x) === norm(t); }); });
    if (match) return addJob(match);
    free.push(t); renderChips(); save(); return true;
  }
  function matching(q) {
    var query = norm(q);
    return jobs.filter(function (j) { return (!query || [j.pt, j.en].concat(j.synonyms || []).some(function (x) { return norm(x).indexOf(query) >= 0; })); }).slice(0, 8);
  }
  function renderSuggestions() {
    var input = $('#vf-cargo-search'), list = $('#vf-cargo-options'), q = input.value.trim(), results = matching(q);
    list.textContent = ''; highlighted = -1;
    results.forEach(function (job, i) { var li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = label(job) + ' · ' + (categories[job.category] || {})[lang()]; b.addEventListener('click', function () { addJob(job); input.value = ''; closeSuggestions(); input.focus(); }); li.appendChild(b); list.appendChild(li); });
    if (q && !results.some(function (j) { return norm(j.pt) === norm(q) || norm(j.en) === norm(q) || (j.synonyms || []).some(function (x) { return norm(x) === norm(q); }); })) {
      var li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.textContent = (lang() === 'en' ? 'Add “' : 'Adicionar “') + q + '”'; b.addEventListener('click', function () { if (addFree(q)) input.value = ''; closeSuggestions(); }); li.appendChild(b); list.appendChild(li);
    }
    list.hidden = !list.children.length; input.setAttribute('aria-expanded', String(!list.hidden));
  }
  function closeSuggestions() { $('#vf-cargo-options').hidden = true; $('#vf-cargo-search').setAttribute('aria-expanded', 'false'); }
  function renderCatalog() {
    var catBox = $('#catalog-categories'), resultBox = $('#catalog-results'), q = norm($('#catalog-search').value);
    catBox.textContent = ''; resultBox.textContent = '';
    [['all', lang() === 'en' ? 'All' : 'Todas']].concat(Object.keys(categories).map(function (id) { return [id, categories[id][lang()]]; })).forEach(function (pair) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'catalog-category'; b.setAttribute('aria-pressed', String(activeCategory === pair[0])); b.textContent = pair[1]; b.addEventListener('click', function () { activeCategory = pair[0]; renderCatalog(); }); catBox.appendChild(b);
    });
    jobs.filter(function (j) { return (activeCategory === 'all' || j.category === activeCategory) && (!q || [j.pt,j.en].concat(j.synonyms || []).some(function (x) { return norm(x).indexOf(q) >= 0; })); }).forEach(function (j) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'catalog-job'; b.setAttribute('aria-pressed', String(staged.some(function (x) { return x.id === j.id; }))); b.textContent = label(j) + ' · ' + (categories[j.category] || {})[lang()];
      b.addEventListener('click', function () { var at = staged.findIndex(function (x) { return x.id === j.id; }); if (at >= 0) staged.splice(at, 1); else if (staged.length + free.length < 5) staged.push(j); renderCatalog(); }); resultBox.appendChild(b);
    });
    $('#catalog-count').textContent = countMessage(staged.length + free.length);
  }
  function syncPills(selectId) {
    var select = document.getElementById(selectId); if (!select) return;
    var values = Array.from(select.selectedOptions).map(function (o) { return o.value; });
    document.querySelectorAll('[data-select="' + selectId + '"]').forEach(function (b) {
      var value = b.dataset.value;
      b.setAttribute('aria-pressed', String(value === 'any' ? !values.length : values.indexOf(value) >= 0));
    });
  }
  function toggleLevels() {
    var types = window.readMulti('vf-vaga-tipo'), intern = types.some(function (x) { return x === 'estagio' || x === 'trainee'; }), onlyIntern = intern && types.every(function (x) { return x === 'estagio' || x === 'trainee'; });
    $('#vf-nivel-wrap').hidden = onlyIntern;
    $('#vf-curso-wrap').hidden = !intern; $('#vf-formatura-wrap').hidden = !intern;
    var bolsa = $('#vf-bolsa'), title = bolsa.parentNode.firstChild;
    bolsa.setAttribute('aria-label', onlyIntern ? 'Bolsa mínima esperada' : 'Remuneração mínima');
    if (title && title.nodeType === 3) title.nodeValue = (onlyIntern ? 'Bolsa mínima esperada' : 'Remuneração mínima');
    var internshipSources = document.querySelector('#vf-tipo [data-t="programas"]');
    if (internshipSources) { internshipSources.hidden = types.indexOf('estagio') < 0; if (internshipSources.hidden && $('#vf-tipo').getAttribute('data-tipo') === 'programas') window.setTipo('linkedin'); }
    syncPills('vf-vaga-tipo'); syncPills('vf-nivel');
  }
  fetch('job-catalog.json').then(function (r) { if (!r.ok) throw new Error('catalog'); return r.json(); }).then(function (data) { jobs = data.jobs || []; categories = data.categories || {}; }).catch(function () { jobs = []; });
  try {
    var old = JSON.parse(localStorage.getItem(window.LS_F || 'radar-filtros-v1') || '{}');
    (old.cargos || []).forEach(function (j) { if (j && j.id && selected.length < 5) selected.push(j); });
    (old.cargoLivre || []).forEach(function (t) { if (selected.length + free.length < 5) free.push(String(t)); });
    if (!selected.length && !free.length && old.cargo) old.cargo.split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0,5).forEach(addFree);
  } catch (_) {}
  renderChips();
  $('#vf-cargo-search').addEventListener('input', renderSuggestions);
  $('#vf-cargo-search').addEventListener('keydown', function (e) {
    var list = $('#vf-cargo-options'), opts = Array.from(list.querySelectorAll('button'));
    if (e.key === 'ArrowDown' && !list.hidden) { e.preventDefault(); highlighted = (highlighted + 1) % opts.length; opts[highlighted].focus(); }
    if (e.key === 'Enter' && this.value.trim()) { e.preventDefault(); addFree(this.value); this.value = ''; closeSuggestions(); }
    if (e.key === 'Escape') closeSuggestions();
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.vf-cargo-wrap')) closeSuggestions(); });
  $('#vf-catalog-open').addEventListener('click', function () { staged = selected.slice(); activeCategory = 'all'; $('#catalog-search').value = ''; renderCatalog(); $('#ov-job-catalog').hidden = false; $('#catalog-search').focus(); });
  $('#catalog-search').addEventListener('input', renderCatalog);
  $('#catalog-close').addEventListener('click', function () { $('#ov-job-catalog').hidden = true; });
  $('#catalog-apply').addEventListener('click', function () { selected = staged.slice(0, Math.max(0, 5 - free.length)); window.selectedJobTitles = selected; renderChips(); save(); $('#ov-job-catalog').hidden = true; $('#vf-catalog-open').focus(); });
  $('#search-profile-form').addEventListener('click', function (e) {
    var b = e.target.closest('.vf-pill[data-select]'); if (!b) return;
    var select = document.getElementById(b.dataset.select), v = b.dataset.value, values = window.readMulti(select.id);
    if (select.id === 'vf-nivel' && v === 'any') values = []; else { var ix = values.indexOf(v); if (ix >= 0) values.splice(ix, 1); else values.push(v); }
    Array.from(select.options).forEach(function (o) { o.selected = values.indexOf(o.value) >= 0; });
    syncPills(select.id);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  ['vf-pais','vf-modalidade','vf-vaga-tipo','vf-nivel','vf-moeda','vf-periodo'].forEach(function (id) {
    var e = document.getElementById(id); e.addEventListener('change', function () { toggleLevels(); save(); });
    e.addEventListener('input', function () { toggleLevels(); save(); });
  });
  document.getElementById('btn-vagas').addEventListener('click', function () {
    var f = JSON.parse(localStorage.getItem(window.LS_F || 'radar-filtros-v1') || '{}');
    $('#vf-pais').value = f.pais || ''; $('#vf-modalidade').value = f.modalidade || '';
    $('#vf-moeda').value = f.moeda || 'BRL'; $('#vf-periodo').value = f.periodo || 'mes';
    ['vf-vaga-tipo','vf-nivel'].forEach(function (id) { var vals = f[id === 'vf-nivel' ? 'niveis' : 'tipos']; if (Array.isArray(vals)) Array.from(document.getElementById(id).options).forEach(function (o) { o.selected = vals.indexOf(o.value) >= 0; }); });
    toggleLevels(); renderChips();
  });
  toggleLevels();
  window.addEventListener('languagechange', function () { renderChips(); renderSuggestions(); renderCatalog(); toggleLevels(); });
})();
