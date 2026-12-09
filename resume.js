(function () {
  'use strict';
  var MAX = 12000;
  var cv = document.getElementById('vf-cv');
  var file = document.getElementById('vf-cvfile');
  var link = document.getElementById('vf-cvlink');
  var attached = document.getElementById('vf-cvanexo');
  var status = document.getElementById('vf-cv-status');
  var count = document.getElementById('vf-cv-count');
  var clear = document.getElementById('vf-cv-clear');
  if (!cv || !file || !link || !attached || !status || !count || !clear) return;

  if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdfjs/pdf.worker.min.js';

  function savedFilters() {
    try { return JSON.parse(localStorage.getItem(window.LS_F || 'radar-filtros-v1') || '{}') || {}; }
    catch (_) { return {}; }
  }
  function persist() {
    try {
      var filters = typeof window.lerFiltros === 'function' ? window.lerFiltros() : savedFilters();
      filters.cv = cv.value;
      filters.cvLink = link.value.trim();
      filters.cvAnexo = attached.checked;
      localStorage.setItem(window.LS_F || 'radar-filtros-v1', JSON.stringify(filters));
    } catch (_) {}
  }
  function say(message) { status.textContent = message; }
  function updateCount() { count.textContent = cv.value.length.toLocaleString(window.LANG === 'en' ? 'en-US' : 'pt-BR') + ' / 12,000'; }
  function setText(value, truncated) {
    var text = String(value || '');
    var didTruncate = !!truncated || text.length > MAX;
    cv.value = text.slice(0, MAX);
    updateCount();
    persist();
    say(didTruncate ? 'Currículo truncado para 12.000 caracteres.' : 'Currículo carregado localmente. O texto será enviado à Manus quando você copiar o prompt.');
    if (typeof window.showVPrompt === 'function') window.showVPrompt();
  }
  function restore() {
    var f = savedFilters();
    cv.value = typeof f.cv === 'string' ? f.cv.slice(0, MAX) : '';
    link.value = typeof f.cvLink === 'string' ? f.cvLink : '';
    attached.checked = f.cvAnexo === true;
    updateCount();
    if (typeof window.showVPrompt === 'function') window.showVPrompt();
  }
  function extractPDF(blob) {
    if (!window.pdfjsLib) return Promise.reject(new Error('PDF.js não está disponível localmente.'));
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdfjs/pdf.worker.min.js';
    return blob.arrayBuffer().then(function (buffer) {
      return window.pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
    }).then(function (doc) {
      var pageNumber = 1, parts = [], chars = 0, truncated = false;
      function next() {
        if (pageNumber > doc.numPages || chars >= MAX) {
          if (pageNumber <= doc.numPages) truncated = true;
          return Promise.resolve({ text: parts.join('\n'), truncated: truncated });
        }
        return doc.getPage(pageNumber++).then(function (page) {
          return page.getTextContent().then(function (content) {
            var text = content.items.map(function (item) { return item.str || ''; }).join(' ').trim();
            if (text) { parts.push(text); chars += text.length + 1; }
            if (chars > MAX) truncated = true;
            return next();
          });
        });
      }
      return next();
    });
  }

  document.getElementById('btn-vagas').addEventListener('click', function () { restore(); });
  cv.addEventListener('input', function () {
    var original = cv.value;
    setText(original, original.length > MAX);
  });
  link.addEventListener('input', function () { persist(); if (typeof window.showVPrompt === 'function') window.showVPrompt(); });
  attached.addEventListener('change', function () { persist(); if (typeof window.showVPrompt === 'function') window.showVPrompt(); });
  document.addEventListener('change', function (event) {
    if (event.target !== file) return;
    var selected = file.files && file.files[0];
    if (!selected) return;
    var name = selected.name.toLowerCase();
    var task;
    if (name.endsWith('.pdf') || selected.type === 'application/pdf') {
      say('Extraindo o PDF localmente no navegador…');
      task = extractPDF(selected).then(function (result) {
        setText(result.text, result.truncated);
        if (!result.text.trim()) say('Não foi possível extrair texto selecionável. Você ainda pode anexar o PDF à conversa da Manus.');
      });
    } else if (/\.(txt|md)$/.test(name) || /text\//.test(selected.type)) {
      task = selected.text().then(function (text) { setText(text, text.length > MAX); });
    } else {
      task = Promise.reject(new Error('Formato não aceito. Use TXT, MD ou PDF.'));
    }
    task.catch(function (error) { say(error && error.message ? error.message : 'Não foi possível ler o arquivo.'); })
      .then(function () { file.value = ''; });
  });
  clear.addEventListener('click', function () {
    cv.value = ''; link.value = ''; attached.checked = false; file.value = '';
    persist(); updateCount(); say('Currículo removido deste navegador.');
    if (typeof window.showVPrompt === 'function') window.showVPrompt();
  });
  restore();
})();
