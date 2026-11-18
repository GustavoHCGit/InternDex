window.RADAR_CONFIG = { supabaseUrl: "", supabaseKey: "" }; /* preencha — veja o README */
(function () {
  'use strict';

  var STATUS = [
    { id: 'interessado', label: 'Interessado', tone: '' },
    { id: 'inscrito', label: 'Inscrito', tone: 'blue' },
    { id: 'andamento', label: 'Em andamento', tone: 'warn' },
    { id: 'aprovado', label: 'Aprovado', tone: 'ok' },
    { id: 'reprovado', label: 'Reprovado', tone: 'bad' },
    { id: 'desistiu', label: 'Desistiu', tone: '' }
  ];
  var CLOSED = ['aprovado', 'reprovado', 'desistiu'];
  var LS_KEY = 'radar-estagios-v1';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------- datas ---------- */
  function todayStart() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parseD(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function daysUntil(s) { var d = parseD(s); return d ? Math.round((d - todayStart()) / 86400000) : null; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function addDays(n) { var d = todayStart(); d.setDate(d.getDate() + n); return toISO(d); }
  function wk(d) { return d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''); }
  function fmtDay(s) {
    var d = parseD(s); if (!d) return '—';
    var y = d.getFullYear() !== todayStart().getFullYear() ? '/' + String(d.getFullYear()).slice(2) : '';
    return wk(d) + ' ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + y;
  }
  function fmtShort(s) {
    var d = parseD(s); if (!d) return '—';
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1);
  }
  function rel(n) {
    if (n == null) return '';
    if (n < -1) return 'há ' + (-n) + ' dias';
    if (n === -1) return 'ontem';
    if (n === 0) return 'hoje';
    if (n === 1) return 'amanhã';
    return 'em ' + n + ' dias';
  }
  function tone(n) { return n < 0 ? 'bad' : n <= 2 ? 'bad' : n <= 7 ? 'warn' : ''; }
  function safeUrl(u) {
    if (!u) return '';
    try {
      var s = String(u).trim();
      if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
      var x = new URL(s);
      return /^https?:$/.test(x.protocol) ? x.href : '';
    } catch (e) { return ''; }
  }
  function newId() {
    try { if (crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /* ---------- dados ---------- */
  var apps = [];
  var vagas = [];
  var store = { db: null, col: null, ready: false, mode: 'loading' };
  var ui = { q: '', filter: 'ativas', sort: 'prazo', view: 'cand' };

  function list() { return apps; }

  function loadLocal() {
    try { var r = localStorage.getItem(LS_KEY); apps = r ? JSON.parse(r) : []; if (!Array.isArray(apps)) apps = []; } catch (e) { apps = []; }
  }
  function persistLocal() { try { localStorage.setItem(LS_KEY, JSON.stringify(apps)); } catch (e) {} }

  var queue = Promise.resolve();
  function enqueue(fn) {
    queue = queue.then(fn).catch(function (e) {
      toast('Não foi possível salvar' + (e && e.message ? ': ' + e.message : ''), true);
    });
    return queue;
  }
  function clean(a) { return JSON.parse(JSON.stringify(a)); }
  function saveApp(a) {
    var i = apps.findIndex(function (x) { return x.id === a.id; });
    if (i >= 0) apps[i] = a; else apps.push(a);
    render();
    if (store.col) return enqueue(function () { return store.col.doc(a.id).set(clean(a)); });
    persistLocal();
  }
  function removeApp(id) {
    apps = apps.filter(function (x) { return x.id !== id; });
    render();
    if (store.col) return enqueue(function () { return store.col.doc(id).delete(); });
    persistLocal();
  }

  /* ---------- eventos e prazos ---------- */
  function eventsOf(a) {
    var ev = [];
    if (a.status === 'interessado' && a.prazoInscricao) ev.push({ date: a.prazoInscricao, label: 'Fim das inscrições', app: a });
    if (CLOSED.indexOf(a.status) < 0) {
      (a.etapas || []).forEach(function (e) {
        if (e.feita) return;
        var nome = e.nome || 'Etapa';
        if (e.data) ev.push({ date: e.data, label: nome, app: a });
        if (e.prazo && e.prazo !== e.data) ev.push({ date: e.prazo, label: 'Prazo: ' + nome, app: a });
      });
    }
    return ev.sort(function (x, y) { return x.date.localeCompare(y.date); });
  }
  function nextInfo(a) {
    var ev = eventsOf(a);
    var up = ev.filter(function (e) { return daysUntil(e.date) >= 0; });
    if (up.length) return { ev: up[0], late: false };
    if (ev.length) return { ev: ev[ev.length - 1], late: true };
    return null;
  }
  function statusOf(id) { return STATUS.find(function (s) { return s.id === id; }) || STATUS[1]; }

  /* ---------- render ---------- */
  var GMAIL = 'https://mail.google.com/mail/u/0/#', ACCT = '';
  function gmailSearch(q) { return GMAIL + 'search/' + encodeURIComponent(q); }

  function render() {
    var L = list();
    var open = L.filter(function (a) { return CLOSED.indexOf(a.status) < 0; });
    var week = 0;
    L.forEach(function (a) { eventsOf(a).forEach(function (e) { var n = daysUntil(e.date); if (n >= 0 && n <= 7) week++; }); });

    var sum = $('#summary');
    if (!store.ready) sum.textContent = 'Carregando suas candidaturas…';
    else if (!L.length) sum.textContent = 'Nenhuma candidatura cadastrada ainda.';
    else sum.textContent = 'Todos os seus processos seletivos, prazos e etapas num lugar só.';
    renderStats(L, open.length, week);

    renderDeadlines(L);
    renderGmail();
    renderChips(L);
    renderCards(L);
    renderVagas();
    renderSync();
  }

  var MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function renderStats(L, ativas, week) {
    var el = $('#stats');
    if (!store.ready || !L.length) { el.hidden = true; return; }
    var emAnd = L.filter(function (a) { return a.status === 'andamento'; }).length;
    var apr = L.filter(function (a) { return a.status === 'aprovado'; }).length;
    var items = [['Candidaturas ativas', ativas, ''], ['Prazos em 7 dias', week, week ? 'warn' : ''], ['Em andamento', emAnd, ''], ['Aprovadas', apr, apr ? 'ok' : '']];
    el.hidden = false;
    el.innerHTML = items.map(function (s) { return '<div class="stat"><b class="' + s[2] + '">' + s[1] + '</b><span>' + s[0] + '</span></div>'; }).join('');
  }

  function renderDeadlines(L) {
    var ev = [];
    L.forEach(function (a) { ev = ev.concat(eventsOf(a)); });
    ev.sort(function (x, y) { return x.date.localeCompare(y.date); });
    var el = $('#deadlines');
    if (!store.ready) { el.innerHTML = '<li><p class="empty-note">Carregando…</p></li>'; return; }
    if (!ev.length) { el.innerHTML = '<li><p class="empty-note">Nenhum prazo em aberto. Cadastre uma candidatura ou importe da Manus.</p></li>'; return; }
    el.innerHTML = ev.slice(0, 9).map(function (e) {
      var n = daysUntil(e.date);
      return '<li><button type="button" data-open="' + esc(e.app.id) + '">' +
        '<span class="dl-date t-' + tone(n) + '"><b>' + pad(parseD(e.date).getDate()) + '</b><i>' + MES[parseD(e.date).getMonth()] + '</i></span>' +
        '<span><span class="dl-name">' + esc(e.app.empresa) + '</span><br><span class="dl-what">' + esc(e.label) + ' · ' + esc(wk(parseD(e.date))) + '</span></span>' +
        '<span class="pill ' + tone(n) + '">' + esc(rel(n)) + '</span></button></li>';
    }).join('');
  }

  function renderGmail() {
    var links = [
      ['Abrir caixa de entrada', GMAIL + 'inbox'],
      ['Estágio e processo seletivo', gmailSearch('(estágio OR "processo seletivo" OR "programa de estágio") newer_than:90d')],
      ['Testes, cases e entrevistas', gmailSearch('(teste OR case OR entrevista OR dinâmica) newer_than:60d')],
      ['Confirmações de inscrição', gmailSearch('(inscrição OR candidatura) newer_than:30d')]
    ];
    $('#gm-top').href = GMAIL + 'inbox';
    $('#gmail').innerHTML = links.map(function (l) {
      return '<a href="' + esc(l[1]) + '" target="_blank" rel="noopener"><span>' + esc(l[0]) + '</span><span>↗</span></a>';
    }).join('');
  }

  function renderChips(L) {
    var counts = { todas: L.length, ativas: L.filter(function (a) { return CLOSED.indexOf(a.status) < 0; }).length };
    STATUS.forEach(function (s) { counts[s.id] = L.filter(function (a) { return a.status === s.id; }).length; });
    var defs = [{ id: 'ativas', label: 'Ativas' }, { id: 'todas', label: 'Todas' }].concat(STATUS);
    $('#chips').innerHTML = defs.map(function (d) {
      return '<button type="button" class="chip" data-filter="' + d.id + '" aria-pressed="' + (ui.filter === d.id) + '">' + esc(d.label) + '<i>' + counts[d.id] + '</i></button>';
    }).join('');
  }

  function renderCards(L) {
    var el = $('#cards');
    if (!store.ready) { el.innerHTML = '<div class="state">Carregando…</div>'; return; }
    $('#toolbar').hidden = !L.length; $('#chips').hidden = !L.length;
    if (!L.length) {
      el.innerHTML = '<section class="empty"><h2>Comece pela primeira candidatura</h2>' +
        '<p>Os processos seletivos que hoje se perdem no Gmail passam a ficar aqui, com data e prazo de cada etapa.</p>' +
        '<ol class="how">' +
        '<li><b>Copie o prompt</b><span>Cole na Manus uma única vez. Ele já leva o link deste site.</span></li>' +
        '<li><b>Mande o link da vaga</b><span>Ela abre a página, lê as etapas e devolve um JSON.</span></li>' +
        '<li><b>Importe aqui</b><span>Prazos e etapas entram organizados, prontos para acompanhar.</span></li>' +
        '</ol>' +
        '<div class="empty-actions"><button class="btn primary" type="button" data-go="manus">Abrir o prompt da Manus</button>' +
        '<button class="btn" type="button" data-go="new">Cadastrar manualmente</button></div></section>';
      return;
    }
    var q = ui.q.trim().toLowerCase();
    var v = L.filter(function (a) {
      if (ui.filter === 'ativas' && CLOSED.indexOf(a.status) >= 0) return false;
      if (ui.filter !== 'ativas' && ui.filter !== 'todas' && a.status !== ui.filter) return false;
      if (q && (a.empresa + ' ' + a.vaga).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    v.sort(function (a, b) {
      if (ui.sort === 'empresa') return (a.empresa || '').localeCompare(b.empresa || '', 'pt-BR');
      if (ui.sort === 'recentes') return (b.criadoEm || 0) - (a.criadoEm || 0);
      var na = nextInfo(a), nb = nextInfo(b);
      var ka = na && !na.late ? na.ev.date : (na ? '8' + na.ev.date : '9');
      var kb = nb && !nb.late ? nb.ev.date : (nb ? '8' + nb.ev.date : '9');
      if (CLOSED.indexOf(a.status) >= 0) ka = 'z' + ka;
      if (CLOSED.indexOf(b.status) >= 0) kb = 'z' + kb;
      return ka.localeCompare(kb);
    });

    var banner = '';
    if (!v.length) {
      el.innerHTML = banner + '<div class="state">' + (L.length ? 'Nenhuma candidatura neste filtro.' : 'Nenhuma candidatura ainda.') + '</div>';
      return;
    }
    el.innerHTML = banner + '<div class="cards">' + v.map(cardHTML).join('') + '</div>';
  }

  function cardHTML(a) {
    var st = statusOf(a.status);
    var closed = CLOSED.indexOf(a.status) >= 0;
    var url = safeUrl(a.link);
    var et = a.etapas || [];
    var done = et.filter(function (e) { return e.feita; }).length;
    var nx = closed ? null : nextInfo(a);

    var head;
    if (a.demo) head = '<span class="pill demo">Exemplo</span>';
    else head = '<select class="status-select" data-tone="' + st.tone + '" data-status="' + esc(a.id) + '" aria-label="Status de ' + esc(a.empresa) + '">' +
      STATUS.map(function (s) { return '<option value="' + s.id + '"' + (s.id === a.status ? ' selected' : '') + '>' + s.label + '</option>'; }).join('') + '</select>';

    var next = '';
    if (nx) {
      var n = daysUntil(nx.ev.date);
      next = '<div class="next t-' + (nx.late ? 'bad' : tone(n)) + '"><div><small>' + (nx.late ? 'Atrasado?' : 'Próximo') + '</small><div class="what">' + esc(nx.ev.label) + '</div><div class="when mono">' + esc(fmtDay(nx.ev.date)) + '</div></div><span class="pill ' + tone(n) + '">' + esc(rel(n)) + '</span></div>';
    } else if (!closed && a.status === 'interessado' && a.prazoInscricao) {
      next = '';
    } else if (closed) {
      next = '<div class="next"><div><small>Encerrada</small><div class="what">' + esc(st.label) + '</div></div></div>';
    } else {
      next = '<div class="next"><div><small>Próximo</small><div class="what">Sem prazos em aberto</div></div></div>';
    }

    var steps = '';
    if (et.length) {
      steps = '<div><div class="steps">' + et.map(function (e) { return '<i class="' + (e.feita ? 'on' : '') + '"></i>'; }).join('') + '</div><div class="steps-label"><span>Etapas</span><span class="mono">' + done + '/' + et.length + '</span></div></div>';
    }

    var pay = '';
    if (a.bolsaMensal || a.beneficios) {
      pay = '<div class="pay">' +
        (a.bolsaMensal ? '<div><small>Bolsa mensal</small><b class="mono">' + esc(a.bolsaMensal) + '</b>' + (a.bolsaFonte ? '<span>' + esc(a.bolsaFonte) + '</span>' : '') + '</div>' : '') +
        (a.beneficios ? '<div><small>Benefícios</small><span>' + esc(a.beneficios) + '</span></div>' : '') + '</div>';
    }
    var foot = '';
    if (!a.demo) {
      foot = '<div class="card-foot">' +
        (url ? '<a class="btn small" href="' + esc(url) + '" target="_blank" rel="noopener">Vaga ↗</a>' : '') +
        '<a class="btn small" href="' + esc(gmailSearch('"' + a.empresa + '"')) + '" target="_blank" rel="noopener">Gmail ↗</a>' +
        '<button class="btn small" type="button" data-open="' + esc(a.id) + '">Editar</button></div>';
    }

    return '<article class="card' + (closed ? ' closed' : '') + '">' +
      '<div class="card-head"><div class="ct"><h3>' + esc(a.empresa) + '</h3><p class="vaga">' + esc(a.vaga || 'Sem nome de vaga') + '</p></div>' + head + '</div>' +
      next + pay + steps + foot + '</article>';
  }

  function renderSync() {
    var t = {
      loading: 'Conectando…',
      cloud: 'Salvo na sua conta' + (ACCT ? ' (' + ACCT + ')' : '') + '.',
      local: 'Modo local: salvo só neste navegador. Para salvar na sua conta, ative o login (veja o README).',
      slow: 'O servidor não respondeu ainda. O que aparece pode estar desatualizado.',
      error: 'Não foi possível carregar os dados salvos. Recarregue a página.'
    }[store.mode];
    $('#sync').textContent = t;
  }

  /* ---------- toast ---------- */
  var toastT;
  function toast(msg, isErr) {
    var t = $('#toast'); t.textContent = msg; t.className = 'toast' + (isErr ? ' err' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3800);
  }

  /* ---------- editor ---------- */
  var editingId = null, delArmed = false;
  function etRow(e) {
    e = e || { nome: '', data: '', prazo: '', feita: false };
    var d = document.createElement('div'); d.className = 'et';
    d.innerHTML =
      '<label class="l nome">Nome da etapa<input class="field et-nome" placeholder="Ex.: Teste online, Case, Entrevista" value="' + esc(e.nome) + '"></label>' +
      '<label class="l">Data prevista<input class="field et-data" type="date" value="' + esc(e.data) + '"></label>' +
      '<label class="l">Prazo para cumprir<input class="field et-prazo" type="date" value="' + esc(e.prazo) + '"></label>' +
      '<div class="tools"><label class="done"><input type="checkbox" class="et-feita"' + (e.feita ? ' checked' : '') + '> Concluída</label><button type="button" class="btn small ghost et-rm">Remover</button></div>';
    return d;
  }
  function openEditor(id) {
    var a = id ? apps.find(function (x) { return x.id === id; }) : null;
    if (id && !a) return;
    editingId = a ? a.id : null;
    var d = a || { empresa: '', vaga: '', link: '', status: 'inscrito', prazoInscricao: '', etapas: [], notas: '' };
    $('#ed-title').textContent = a ? 'Editar candidatura' : 'Nova candidatura';
    $('#f-empresa').value = d.empresa; $('#f-vaga').value = d.vaga; $('#f-link').value = d.link;
    $('#f-status').value = d.status; $('#f-insc').value = d.prazoInscricao || ''; $('#f-notas').value = d.notas || '';
    $('#f-bolsa').value = d.bolsaMensal || ''; $('#f-bolsafonte').value = d.bolsaFonte || ''; $('#f-benef').value = d.beneficios || '';
    var lst = $('#et-list'); lst.innerHTML = '';
    (d.etapas || []).forEach(function (e) { lst.appendChild(etRow(e)); });
    $('#ed-err').textContent = '';
    delArmed = false; var del = $('#ed-del'); del.hidden = !a; del.textContent = 'Excluir';
    $('#ov-edit').hidden = false;
    setTimeout(function () { $('#f-empresa').focus(); }, 0);
  }
  function closeEditor() { $('#ov-edit').hidden = true; }

  function saveEditor() {
    var empresa = $('#f-empresa').value.trim();
    if (!empresa) { $('#ed-err').textContent = 'Informe o nome da empresa.'; $('#f-empresa').focus(); return; }
    var prev = editingId ? apps.find(function (x) { return x.id === editingId; }) : null;
    var etapas = Array.prototype.map.call(document.querySelectorAll('#et-list .et'), function (r) {
      return { nome: $('.et-nome', r).value.trim(), data: $('.et-data', r).value, prazo: $('.et-prazo', r).value, feita: $('.et-feita', r).checked };
    }).filter(function (e) { return e.nome || e.data || e.prazo; });
    var a = {
      id: prev ? prev.id : newId(), criadoEm: prev ? prev.criadoEm : Date.now(),
      empresa: empresa, vaga: $('#f-vaga').value.trim(), link: $('#f-link').value.trim(),
      status: $('#f-status').value, prazoInscricao: $('#f-insc').value, etapas: etapas, notas: $('#f-notas').value.trim(),
      bolsaMensal: $('#f-bolsa').value.trim(), bolsaFonte: $('#f-bolsafonte').value.trim(), beneficios: $('#f-benef').value.trim()
    };
    saveApp(a); closeEditor(); toast('Candidatura salva');
  }

  /* ---------- Manus: prompts e importação ---------- */
  var JSON_EX = '{\n  "empresa": "Nome da empresa",\n  "vaga": "Nome do programa ou da vaga",\n  "link": "URL da candidatura",\n  "status": "inscrito",\n  "prazoInscricao": "AAAA-MM-DD",\n  "etapas": [\n    { "nome": "Teste online", "data": "AAAA-MM-DD", "prazo": "AAAA-MM-DD" },\n    { "nome": "Entrevista", "data": "AAAA-MM-DD", "prazo": "" }\n  ],\n  "bolsaMensal": "R$ 0.000",\n  "bolsaFonte": "página da vaga, ou estimativa com o nome do site consultado",\n  "beneficios": "VR, VT, plano de saúde etc.",\n  "notas": "Documentos exigidos e observações importantes"\n}';

  function prompt1Base() {
    return 'Você é meu assistente de organização de candidaturas de estágio. Toda vez que eu te enviar o link de uma candidatura, faça exatamente isto:\n\n' +
      '1. Abra o link no navegador e leia a página inteira, incluindo seções como "Etapas", "Processo seletivo", "Cronograma", "Calendário", "Perguntas frequentes" e "Requisitos". Se a página pedir login e eu já estiver logado no navegador, continue normalmente.\n\n' +
      '2. Apenas leia. Não preencha formulários, não clique em "Inscrever-se", "Enviar" ou "Finalizar" e não altere nada na minha conta.\n\n' +
      '3. Extraia:\n' +
      '- empresa e nome do programa ou da vaga;\n' +
      '- data final para inscrição;\n' +
      '- todas as etapas do processo seletivo, na ordem (por exemplo: inscrição, testes online, vídeo, case, dinâmica de grupo, entrevistas, oferta);\n' +
      '- para cada etapa: a data prevista e o prazo que eu tenho para cumprir (por exemplo, entregar o teste em 3 dias ou enviar documentos até certa data);\n' +
      '- bolsa-auxílio mensal e benefícios (vale-refeição, vale-transporte, plano de saúde etc.) quando a página informar;\n' +
      '- documentos exigidos e observações importantes, em poucas linhas.\n\n' +
      '4. Escreva todas as datas no formato AAAA-MM-DD. Se a página não informar o ano, use o próximo ano em que aquela data ainda não passou. Se a data for apenas um mês ou um período, deixe o campo como "" e escreva o período em "notas".\n\n' +
      '5. Não invente nada. Se uma informação não estiver na página, deixe o campo como "" e anote em "notas" o que faltou. A única exceção é a bolsa: se a página não informar o valor, pesquise na web quanto essa empresa costuma pagar de bolsa-auxílio a estagiários nessa área e cidade (por exemplo em Glassdoor, Vagas.com, Catho, LinkedIn e relatos recentes de estagiários). Se encontrar, preencha "bolsaMensal" com o valor ou a faixa mais comum e escreva em "bolsaFonte" que é uma estimativa, de qual site veio e o ano da informação. Se a página informar o valor, escreva "página da vaga" em "bolsaFonte". Se não achar nada confiável, deixe "bolsaMensal" como "" e diga isso em "notas".\n\n' +
      '6. Use "status": "inscrito" quando eu disser que já me candidatei e "interessado" quando eu disser que ainda vou me candidatar.\n\n' +
      '7. Monte um bloco de código JSON válido neste formato:\n\n' + JSON_EX + '\n\n' +
      '';
  }
  function prompt2Base() {
    var nomes = [];
    apps.forEach(function (a) { if (CLOSED.indexOf(a.status) < 0 && a.empresa && nomes.indexOf(a.empresa) < 0) nomes.push(a.empresa); });
    var lista = nomes.length ? nomes.join(', ') : 'todas as empresas em que eu me candidatei';
    return 'Abra o Gmail no navegador (já estou logado) e procure e-mails dos últimos 60 dias sobre processos seletivos de estágio. Busque por "estágio", "processo seletivo", "teste online", "entrevista", "case" e pelos nomes destas empresas: ' + lista + '.\n\n' +
      'Apenas leia. Não responda e-mails, não arquive, não apague e não clique em links de testes ou formulários.\n\n' +
      'Para cada empresa com novidades (convite para teste, entrevista marcada, mudança de data, prazo novo, reprovação ou aprovação), extraia a etapa, a data e o prazo para cumprir. Datas no formato AAAA-MM-DD. Não invente nada: o que não estiver no e-mail fica como "".\n\n' +
      'Monte um bloco de código JSON válido contendo uma lista com um objeto por empresa, neste formato:\n\n[\n' + JSON_EX.replace(/^/gm, '  ') + '\n]\n\n' +
      'Se algum e-mail trouxer valor de bolsa ou benefícios, preencha "bolsaMensal", "beneficios" e escreva "e-mail" em "bolsaFonte".\n\n' +
      'Use "status": "andamento" se houver etapa nova ou marcada, "reprovado" se o e-mail disser que não segui no processo e "aprovado" se houve oferta.';
  }
  function siteUrl() { var u = location.href.split('#')[0].split('?')[0]; return /^https?:/.test(u) ? u : '[cole aqui o link do seu site]'; }
  function deliver(onde) {
    return '\n\nENTREGA: meu painel fica em ' + siteUrl() + ' . Use o meu navegador, onde já estou logado. Abra o link, ' + onde + ' Confirme que apareceu no painel e me diga o que entrou. Neste painel você pode clicar e digitar (a regra de apenas ler vale para as páginas das empresas e do Gmail). Se o painel pedir login, pare e me avise, sem criar conta. Se não conseguir abrir o painel, envie o JSON aqui no chat.';
  }
  var DEL_C = 'clique em "Atualizar com a Manus", cole o JSON no campo "Resposta da Manus (JSON)" e clique em "Importar".';
  var DEL_V = 'abra a aba "Vagas abertas", clique em "Buscar vagas com a Manus", cole o JSON no campo "Resposta da Manus (JSON)" e clique em "Importar vagas".';
  function prompt1() { return 'Meu painel de candidaturas é o site ' + siteUrl() + ' .\n\n' + prompt1Base() + deliver(DEL_C); }
  function prompt2() { return prompt2Base() + deliver(DEL_C); }
  function promptVagas() { return promptVagasBase() + deliver(DEL_V); }

  var tab = 1;
  function showPrompt() {
    $('#prompt-text').textContent = tab === 1 ? prompt1() : prompt2();
    $('#tab-1').setAttribute('aria-pressed', tab === 1); $('#tab-2').setAttribute('aria-pressed', tab === 2);
  }
  function copyText(text, el) {
    function fallback() {
      var r = document.createRange(); r.selectNodeContents(el); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
      toast('Selecionei o texto. Use Ctrl+C (ou Cmd+C) para copiar.');
    }
    try { navigator.clipboard.writeText(text).then(function () { toast('Prompt copiado'); }, fallback); } catch (e) { fallback(); }
  }

  function extractJSON(t) {
    t = t.trim();
    var f = t.match(/```(?:json)?\s*([\s\S]*?)```/i); if (f) t = f[1].trim();
    var a = t.search(/[\[{]/); if (a < 0) throw new Error('Não encontrei JSON no texto colado.');
    var end = Math.max(t.lastIndexOf(']'), t.lastIndexOf('}'));
    var data = JSON.parse(t.slice(a, end + 1));
    if (data && !Array.isArray(data) && Array.isArray(data.candidaturas)) data = data.candidaturas;
    return Array.isArray(data) ? data : [data];
  }
  function normDate(v) {
    v = String(v == null ? '' : v).trim();
    var m = v.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
    var b = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/); return b ? b[3] + '-' + b[2] + '-' + b[1] : '';
  }
  function pick(o, keys) { for (var i = 0; i < keys.length; i++) { if (o[keys[i]] != null && o[keys[i]] !== '') return o[keys[i]]; } return ''; }
  function norm(o) {
    return {
      empresa: String(pick(o, ['empresa', 'company'])).trim(),
      vaga: String(pick(o, ['vaga', 'programa', 'cargo'])).trim(),
      link: String(pick(o, ['link', 'url'])).trim(),
      status: STATUS.some(function (s) { return s.id === o.status; }) ? o.status : '',
      prazoInscricao: normDate(pick(o, ['prazoInscricao', 'prazo_inscricao', 'fimInscricao'])),
      etapas: (Array.isArray(o.etapas) ? o.etapas : []).map(function (e) {
        return { nome: String(pick(e, ['nome', 'name'])).trim(), data: normDate(e.data), prazo: normDate(e.prazo), feita: !!e.feita };
      }),
      bolsaMensal: String(pick(o, ['bolsaMensal', 'bolsa', 'salario'])).trim(),
      bolsaFonte: String(pick(o, ['bolsaFonte', 'fonteBolsa'])).trim(),
      beneficios: String(pick(o, ['beneficios', 'benefícios'])).trim(),
      notas: String(pick(o, ['notas', 'observacoes'])).trim(),
      id: o.id ? String(o.id) : '', criadoEm: o.criadoEm
    };
  }
  function keyOf(a) { return (String(a.empresa).toLowerCase() + '|' + String(a.vaga).toLowerCase()); }
  function sameLink(a, b) { return a && b && a.replace(/\/+$/, '').toLowerCase() === b.replace(/\/+$/, '').toLowerCase(); }

  function importText(text) {
    var items = extractJSON(text).map(norm).filter(function (x) { return x.empresa; });
    if (!items.length) throw new Error('Nenhuma candidatura com nome de empresa foi encontrada.');
    var added = 0, updated = 0;
    items.forEach(function (n) {
      var ex = apps.find(function (a) { return (n.id && a.id === n.id) || sameLink(a.link, n.link) || keyOf(a) === keyOf(n) || (!n.vaga && a.empresa.toLowerCase() === n.empresa.toLowerCase()); });
      if (!ex) {
        saveApp({ id: n.id || newId(), criadoEm: n.criadoEm || Date.now(), empresa: n.empresa, vaga: n.vaga, link: n.link, status: n.status || 'inscrito',
          prazoInscricao: n.prazoInscricao, etapas: n.etapas, notas: n.notas,
          bolsaMensal: n.bolsaMensal, bolsaFonte: n.bolsaFonte, beneficios: n.beneficios });
        added++;
      } else {
        var m = clean(ex);
        if (n.vaga) m.vaga = n.vaga;
        if (n.link) m.link = n.link;
        if (n.status) m.status = n.status;
        if (n.prazoInscricao) m.prazoInscricao = n.prazoInscricao;
        if (n.bolsaMensal) { m.bolsaMensal = n.bolsaMensal; m.bolsaFonte = n.bolsaFonte; }
        if (n.beneficios) m.beneficios = n.beneficios;
        m.etapas = m.etapas || [];
        n.etapas.forEach(function (e) {
          var t = m.etapas.find(function (x) { return x.nome.toLowerCase() === e.nome.toLowerCase(); });
          if (t) { if (e.data) t.data = e.data; if (e.prazo) t.prazo = e.prazo; if (e.feita) t.feita = true; }
          else if (e.nome) m.etapas.push(e);
        });
        if (n.notas && (m.notas || '').indexOf(n.notas) < 0) m.notas = m.notas ? m.notas + '\n' + n.notas : n.notas;
        saveApp(m); updated++;
      }
    });
    return { added: added, updated: updated };
  }

  /* ---------- eventos ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var o = t.closest && t.closest('[data-open]'); if (o) { openEditor(o.getAttribute('data-open')); return; }
    var f = t.closest && t.closest('[data-filter]'); if (f) { ui.filter = f.getAttribute('data-filter'); render(); return; }
    var g = t.closest && t.closest('[data-go]'); if (g) { $({ manus: '#btn-manus', vagas: '#btn-vagas' }[g.getAttribute('data-go')] || '#btn-new').click(); return; }
    var vw = t.closest && t.closest('[data-view]'); if (vw) { ui.view = vw.getAttribute('data-view'); render(); return; }
    var vf = t.closest && t.closest('[data-vfilter]'); if (vf) { vui.filter = vf.getAttribute('data-vfilter'); renderVagas(); return; }
    var vs = t.closest && t.closest('[data-vsave]'); if (vs) { guardarVaga(vs.getAttribute('data-vsave')); return; }
    var vd = t.closest && t.closest('[data-vdel]');
    if (vd) {
      if (vd.getAttribute('data-armed') !== '1') {
        vd.setAttribute('data-armed', '1'); vd.textContent = 'Confirmar';
        setTimeout(function () { if (vd.isConnected) { vd.removeAttribute('data-armed'); vd.textContent = 'Descartar'; } }, 3500);
      } else { removeVaga(vd.getAttribute('data-vdel')); toast('Vaga descartada'); }
      return;
    }
    if (t.classList && t.classList.contains('ov') && t.id !== 'ov-login') { t.hidden = true; return; }
    var rm = t.closest && t.closest('.et-rm'); if (rm) { rm.closest('.et').remove(); return; }
  });
  document.addEventListener('change', function (ev) {
    var s = ev.target.closest && ev.target.closest('[data-status]');
    if (s) {
      var a = apps.find(function (x) { return x.id === s.getAttribute('data-status'); });
      if (a) { var m = clean(a); m.status = s.value; saveApp(m); }
    }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { $('#ov-edit').hidden = true; $('#ov-manus').hidden = true; $('#ov-vagas').hidden = true; } });

  $('#q').addEventListener('input', function (e) { ui.q = e.target.value; renderCards(list()); });
  $('#sort').addEventListener('change', function (e) { ui.sort = e.target.value; renderCards(list()); });
  $('#btn-new').addEventListener('click', function () { openEditor(null); });
  $('#et-add').addEventListener('click', function () { var r = etRow(); $('#et-list').appendChild(r); $('.et-nome', r).focus(); });
  $('#ed-cancel').addEventListener('click', closeEditor);
  $('#ed-save').addEventListener('click', saveEditor);
  $('#ed-del').addEventListener('click', function () {
    if (!delArmed) { delArmed = true; this.textContent = 'Confirmar exclusão'; return; }
    removeApp(editingId); closeEditor(); toast('Candidatura excluída');
  });
  $('#f-status').innerHTML = STATUS.map(function (s) { return '<option value="' + s.id + '">' + s.label + '</option>'; }).join('');

  $('#btn-manus').addEventListener('click', function () { $('#mn-err').textContent = ''; showPrompt(); $('#ov-manus').hidden = false; });
  $('#tab-1').addEventListener('click', function () { tab = 1; showPrompt(); });
  $('#tab-2').addEventListener('click', function () { tab = 2; showPrompt(); });
  $('#copy-prompt').addEventListener('click', function () { copyText($('#prompt-text').textContent, $('#prompt-text')); });
  $('#mn-close').addEventListener('click', function () { $('#ov-manus').hidden = true; });
  $('#mn-import').addEventListener('click', function () {
    var txt = $('#import-text').value;
    if (!txt.trim()) { $('#mn-err').textContent = 'Cole o JSON que a Manus devolveu.'; return; }
    try {
      var r = importText(txt);
      $('#import-text').value = ''; $('#mn-err').textContent = ''; $('#ov-manus').hidden = true;
      toast(r.added + (r.added === 1 ? ' nova' : ' novas') + ' · ' + r.updated + (r.updated === 1 ? ' atualizada' : ' atualizadas'));
    } catch (e) {
      $('#mn-err').textContent = 'Não consegui ler esse texto: ' + e.message + ' Peça à Manus para responder só com o JSON.';
    }
  });

  /* ---------- vagas abertas ---------- */
  var LS_V = 'radar-vagas-v1', LS_F = 'radar-filtros-v1';
  var vui = { q: '', filter: 'abertas' };
  var vready = false;

  function loadLocalV() {
    try { var r = localStorage.getItem(LS_V); vagas = r ? JSON.parse(r) : []; if (!Array.isArray(vagas)) vagas = []; } catch (e) { vagas = []; }
    vready = true;
  }
  function persistV() { try { localStorage.setItem(LS_V, JSON.stringify(vagas)); } catch (e) {} }
  function subscribeVagas() {
    var tm = setTimeout(function () { if (!vready) { vready = true; render(); } }, 10000);
    store.vcol.onSnapshot(function (snap) {
      clearTimeout(tm);
      vagas = snap.docs.map(function (d) { var x = d.data() || {}; x.id = d.id; return x; });
      vready = true; render();
    }, function () { clearTimeout(tm); vready = true; render(); });
  }
  function saveVaga(v) {
    var i = vagas.findIndex(function (x) { return x.id === v.id; });
    if (i >= 0) vagas[i] = v; else vagas.push(v);
    render();
    if (store.vcol) return enqueue(function () { return store.vcol.doc(v.id).set(clean(v)); });
    persistV();
  }
  function removeVaga(id) {
    vagas = vagas.filter(function (x) { return x.id !== id; });
    render();
    if (store.vcol) return enqueue(function () { return store.vcol.doc(id).delete(); });
    persistV();
  }
  function vagaInfo(v) { var n = daysUntil(v.prazoInscricao); return { n: n, closed: n != null && n < 0 }; }

  function renderVagas() {
    var abertas = vagas.filter(function (v) { return !vagaInfo(v).closed; });
    $('#vt-cand').textContent = apps.length;
    $('#vt-vagas').textContent = abertas.length;
    Array.prototype.forEach.call(document.querySelectorAll('[data-view]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-view') === ui.view); });
    $('#cand-view').hidden = ui.view !== 'cand';
    $('#vagas-view').hidden = ui.view !== 'vagas';
    if (ui.view !== 'vagas') return;

    var el = $('#vagas-list');
    $('#vsearch').hidden = !vagas.length; $('#vchips').hidden = !vagas.length;
    if (!vready) { el.innerHTML = '<div class="state">Carregando…</div>'; return; }
    if (!vagas.length) {
      el.innerHTML = '<section class="empty"><h2>Descubra vagas sem caçar em cada site</h2>' +
        '<p>A Manus pesquisa programas de estágio abertos nas empresas que você escolher e devolve link, bolsa, prazo de inscrição e requisitos obrigatórios.</p>' +
        '<ol class="how">' +
        '<li><b>Diga o que procura</b><span>Empresas, curso, cidade e ano de formatura.</span></li>' +
        '<li><b>Cole o prompt na Manus</b><span>Ela lê as páginas de carreira e os sites de vagas, sem se inscrever em nada.</span></li>' +
        '<li><b>Importe o resultado</b><span>As vagas aparecem aqui, ordenadas por quem fecha primeiro.</span></li>' +
        '</ol><div class="empty-actions"><button class="btn primary" type="button" data-go="vagas">Montar o prompt de busca</button></div></section>';
      return;
    }
    var encerradas = vagas.length - abertas.length;
    var defs = [['abertas', 'Abertas', abertas.length], ['encerradas', 'Encerradas', encerradas], ['todas', 'Todas', vagas.length]];
    $('#vchips').innerHTML = defs.map(function (d) {
      return '<button type="button" class="chip" data-vfilter="' + d[0] + '" aria-pressed="' + (vui.filter === d[0]) + '">' + d[1] + '<i>' + d[2] + '</i></button>';
    }).join('');

    var q = vui.q.trim().toLowerCase();
    var v = vagas.filter(function (x) {
      var c = vagaInfo(x).closed;
      if (vui.filter === 'abertas' && c) return false;
      if (vui.filter === 'encerradas' && !c) return false;
      if (q && ((x.empresa || '') + ' ' + (x.vaga || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    v.sort(function (a, b) {
      function k(x) { var i = vagaInfo(x); return i.closed ? 'z' + x.prazoInscricao : (x.prazoInscricao ? 'a' + x.prazoInscricao : 'm'); }
      return k(a).localeCompare(k(b));
    });
    if (!v.length) { el.innerHTML = '<div class="state">Nenhuma vaga neste filtro.</div>'; return; }
    el.innerHTML = '<div class="cards">' + v.map(vcardHTML).join('') + '</div>';
  }

  function vcardHTML(v) {
    var inf = vagaInfo(v), url = safeUrl(v.link);
    var tn = inf.closed ? 'bad' : (inf.n == null ? '' : tone(inf.n));
    var pill = v.prazoInscricao
      ? '<span class="pill ' + tn + '">' + (inf.closed ? 'Encerrada' : esc(rel(inf.n))) + '</span>'
      : '<span class="pill">Sem data</span>';
    var prazo = v.prazoInscricao
      ? '<div class="next t-' + (inf.closed ? 'bad' : tn) + '"><div><small>Inscrições até</small><div class="what mono">' + esc(fmtDay(v.prazoInscricao)) + '</div></div></div>'
      : '<div class="next"><div><small>Inscrições</small><div class="what">Data limite não informada</div></div></div>';
    var pay = '';
    if (v.bolsaMensal || v.beneficios || v.local) {
      pay = '<div class="pay">' +
        (v.bolsaMensal ? '<div><small>Bolsa mensal</small><b class="mono">' + esc(v.bolsaMensal) + '</b>' + (v.bolsaFonte ? '<span>' + esc(v.bolsaFonte) + '</span>' : '') + '</div>' : '') +
        (v.local ? '<div><small>Local</small><span>' + esc(v.local) + '</span></div>' : '') +
        (v.beneficios ? '<div><small>Benefícios</small><span>' + esc(v.beneficios) + '</span></div>' : '') + '</div>';
    }
    var req = v.requisitos
      ? '<details class="req"' + (v.requisitos.length < 160 ? ' open' : '') + '><summary>Requisitos obrigatórios</summary><div class="req-body">' + esc(v.requisitos) + '</div></details>'
      : '<p class="hint">Requisitos não informados.</p>';
    return '<article class="card' + (inf.closed ? ' closed' : '') + '">' +
      '<div class="card-head">' +
      '<div class="ct"><h3>' + esc(v.empresa) + '</h3><p class="vaga">' + esc(v.vaga || 'Programa de estágio') + '</p></div>' + pill + '</div>' +
      prazo + pay + req +
      '<div class="card-foot">' +
      (url ? '<a class="btn small primary" href="' + esc(url) + '" target="_blank" rel="noopener">Me candidatar ↗</a>' : '') +
      '<button class="btn small" type="button" data-vsave="' + esc(v.id) + '">Guardar nas candidaturas</button>' +
      '<button class="btn small danger" type="button" data-vdel="' + esc(v.id) + '">Descartar</button></div></article>';
  }

  function guardarVaga(id) {
    var v = vagas.find(function (x) { return x.id === id; }); if (!v) return;
    var notas = [];
    if (v.requisitos) notas.push('Requisitos: ' + v.requisitos);
    if (v.local) notas.push('Local: ' + v.local);
    saveApp({ id: newId(), criadoEm: Date.now(), empresa: v.empresa, vaga: v.vaga || '', link: v.link || '', status: 'interessado',
      prazoInscricao: v.prazoInscricao || '', etapas: [], notas: notas.join('\n'),
      bolsaMensal: v.bolsaMensal || '', bolsaFonte: v.bolsaFonte || '', beneficios: v.beneficios || '' });
    removeVaga(v.id);
    toast('Guardada em Candidaturas como "Interessado"');
  }

  function normV(o) {
    return {
      empresa: String(pick(o, ['empresa', 'company'])).trim(),
      vaga: String(pick(o, ['vaga', 'titulo', 'programa', 'cargo'])).trim(),
      link: String(pick(o, ['link', 'url'])).trim(),
      prazoInscricao: normDate(pick(o, ['prazoInscricao', 'prazo_inscricao', 'fimInscricao'])),
      bolsaMensal: String(pick(o, ['bolsaMensal', 'bolsa', 'salario'])).trim(),
      bolsaFonte: String(pick(o, ['bolsaFonte', 'fonteBolsa'])).trim(),
      beneficios: String(pick(o, ['beneficios', 'benefícios'])).trim(),
      requisitos: String(pick(o, ['requisitos', 'descricao', 'requisitosObrigatorios'])).trim(),
      local: String(pick(o, ['local', 'cidade'])).trim(),
      fonte: String(pick(o, ['fonte', 'origem'])).trim()
    };
  }
  function importVagas(text) {
    var items = extractJSON(text).map(normV).filter(function (x) { return x.empresa; });
    if (!items.length) throw new Error('Nenhuma vaga com nome de empresa foi encontrada.');
    var added = 0, upd = 0, skip = 0;
    items.forEach(function (n) {
      var ex = vagas.find(function (a) { return sameLink(a.link, n.link) || keyOf(a) === keyOf(n); });
      if (!ex) {
        if (n.link && apps.some(function (a) { return sameLink(a.link, n.link); })) { skip++; return; }
        var nv = clean(n); nv.id = newId(); nv.criadoEm = Date.now();
        saveVaga(nv); added++;
      } else {
        var m = clean(ex);
        Object.keys(n).forEach(function (k) { if (n[k]) m[k] = n[k]; });
        saveVaga(m); upd++;
      }
    });
    return { added: added, upd: upd, skip: skip };
  }

  function getFiltros() { try { return JSON.parse(localStorage.getItem(LS_F)) || {}; } catch (e) { return {}; } }
  function lerFiltros() {
    return { empresas: $('#vf-empresas').value.trim(), curso: $('#vf-curso').value.trim(), cidade: $('#vf-cidade').value.trim(), formatura: $('#vf-formatura').value.trim() };
  }
  function promptVagasBase() {
    var f = lerFiltros();
    var h = new Date();
    var hoje = pad(h.getDate()) + '/' + pad(h.getMonth() + 1) + '/' + h.getFullYear();
    return 'Hoje é ' + hoje + '. Você é meu assistente de busca de vagas de estágio. Pesquise e me devolva os programas e vagas de estágio que estão ABERTOS para inscrição agora.\n\n' +
      'Meu perfil:\n' +
      '- Empresas de interesse: ' + (f.empresas || 'grandes empresas e bancos do Brasil') + '\n' +
      '- Curso: ' + (f.curso || 'qualquer curso') + '\n' +
      '- Cidade ou modalidade: ' + (f.cidade || 'qualquer cidade ou remoto') + '\n' +
      '- Previsão de formatura: ' + (f.formatura || 'não informada') + '\n\n' +
      'Onde procurar: primeiro as páginas oficiais de carreira e de programas de estágio das empresas acima; depois Gupy, Vagas.com, Catho, LinkedIn Vagas, Infojobs, CIEE e IEL. Se eu estiver logado no navegador, pode usar minha sessão. Prefira sempre a página oficial da empresa.\n\n' +
      'Regras:\n' +
      '1. Apenas leia e pesquise. Não se candidate, não crie conta, não preencha formulários e não clique em "Enviar" ou "Inscrever-se".\n' +
      '2. Inclua somente vagas com inscrições abertas hoje. Se a data limite já passou ou a página diz encerrado, ignore.\n' +
      '3. Abra a página de cada vaga e extraia: empresa; nome do programa ou da vaga; local ou modalidade; link direto da vaga ou da inscrição (não o link de uma busca); data final das inscrições; bolsa-auxílio mensal; benefícios; e os requisitos obrigatórios (curso, semestre ou ano de formatura, idiomas, disponibilidade de horas, etc.), em texto curto.\n' +
      '4. Datas no formato AAAA-MM-DD. Se a página não informar a data limite, deixe "" e não invente.\n' +
      '5. Bolsa: se a página não informar, pesquise quanto a empresa costuma pagar a estagiários nessa área e cidade (Glassdoor, Vagas.com, Catho, LinkedIn, relatos recentes). Preencha "bolsaMensal" com o valor ou faixa mais comum e escreva em "bolsaFonte" que é estimativa, o site e o ano. Se a página informar, escreva "página da vaga". Se não achar nada confiável, deixe "".\n' +
      '6. Não repita vagas e não invente nenhuma informação. No máximo 20 vagas, começando pelas que fecham primeiro.\n' +
      '7. Monte um bloco de código JSON válido, uma lista com um objeto por vaga:\n\n' +
      '[\n  {\n    "empresa": "Nome da empresa",\n    "vaga": "Nome do programa ou da vaga",\n    "local": "São Paulo/SP ou Remoto",\n    "link": "URL direta da vaga",\n    "prazoInscricao": "AAAA-MM-DD",\n    "bolsaMensal": "R$ 0.000",\n    "bolsaFonte": "página da vaga, ou estimativa com site e ano",\n    "beneficios": "VR, VT, plano de saúde etc.",\n    "requisitos": "Requisitos obrigatórios em poucas linhas",\n    "fonte": "site onde a vaga foi encontrada"\n  }\n]';
  }
  function showVPrompt() { $('#vprompt').textContent = promptVagas(); }

  $('#btn-vagas').addEventListener('click', function () {
    var f = getFiltros();
    $('#vf-empresas').value = f.empresas || ''; $('#vf-curso').value = f.curso || ''; $('#vf-cidade').value = f.cidade || ''; $('#vf-formatura').value = f.formatura || '';
    $('#vg-err').textContent = ''; showVPrompt(); $('#ov-vagas').hidden = false;
  });
  ['#vf-empresas', '#vf-curso', '#vf-cidade', '#vf-formatura'].forEach(function (s) {
    $(s).addEventListener('input', function () { try { localStorage.setItem(LS_F, JSON.stringify(lerFiltros())); } catch (e) {} showVPrompt(); });
  });
  $('#copy-vprompt').addEventListener('click', function () { copyText($('#vprompt').textContent, $('#vprompt')); });
  $('#vg-close').addEventListener('click', function () { $('#ov-vagas').hidden = true; });
  $('#vq').addEventListener('input', function (e) { vui.q = e.target.value; renderVagas(); });
  $('#vg-import').addEventListener('click', function () {
    var txt = $('#vimport').value;
    if (!txt.trim()) { $('#vg-err').textContent = 'Cole o JSON que a Manus devolveu.'; return; }
    try {
      var r = importVagas(txt);
      $('#vimport').value = ''; $('#vg-err').textContent = ''; $('#ov-vagas').hidden = true;
      toast(r.added + (r.added === 1 ? ' vaga nova' : ' vagas novas') + ' · ' + r.upd + ' atualizada(s)' + (r.skip ? ' · ' + r.skip + ' já em candidaturas' : ''));
    } catch (e) {
      $('#vg-err').textContent = 'Não consegui ler esse texto: ' + e.message + ' Peça à Manus para responder só com o JSON.';
    }
  });

  /* ---------- backup ---------- */
  function downloadFile(name, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  function setupExport() {
    var b = $('#btn-export'); b.hidden = false;
    b.addEventListener('click', function () {
      if (!apps.length && !vagas.length) { toast('Ainda não há dados para exportar.'); return; }
      downloadFile('radar-de-estagios-backup.json', JSON.stringify({ candidaturas: apps, vagas: vagas }, null, 2));
    });
  }

  /* ---------- login + armazenamento na conta (Supabase) ---------- */
  var sbc = null;
  function supaStore(sb, uid) {
    var pend = 0;
    function done(r) { pend--; if (r.error) throw r.error; }
    function col(kind) {
      return {
        doc: function (id) {
          return {
            set: function (data) { pend++; return sb.from('items').upsert({ user_id: uid, kind: kind, id: id, data: data, updated_at: new Date().toISOString() }).then(done); },
            delete: function () { pend++; return sb.from('items').delete().match({ user_id: uid, kind: kind, id: id }).then(done); }
          };
        },
        onSnapshot: function (ok, err) {
          function load() {
            if (pend) return;
            sb.from('items').select('id,data').eq('kind', kind).then(function (r) {
              if (r.error) { err(r.error); return; }
              if (pend) return;
              ok({ docs: r.data.map(function (x) { return { id: x.id, data: function () { return x.data; } }; }) });
            });
          }
          load();
          setInterval(function () { if (!document.hidden) load(); }, 30000);
          document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
        }
      };
    }
    return { collection: col };
  }
  var LOGIN_ERR = { 'Invalid login credentials': 'E-mail ou senha incorretos.', 'User already registered': 'Este e-mail já tem conta. Toque em Entrar.', 'Email not confirmed': 'Confirme o e-mail que você recebeu e tente de novo.' };
  function login() {
    return new Promise(function (resolve) {
      var ov = $('#ov-login'), err = $('#lg-err'); ov.hidden = false; $('#lg-email').focus();
      function go(signup) {
        var e = $('#lg-email').value.trim(), p = $('#lg-pass').value;
        if (!e || p.length < 6) { err.textContent = 'Informe o e-mail e uma senha de pelo menos 6 caracteres.'; return; }
        err.textContent = '';
        var call = signup ? sbc.auth.signUp({ email: e, password: p }) : sbc.auth.signInWithPassword({ email: e, password: p });
        call.then(function (r) {
          if (r.error) { err.textContent = LOGIN_ERR[r.error.message] || r.error.message; return; }
          if (!r.data.session) { err.textContent = 'Conta criada. Confirme o e-mail que você recebeu e depois toque em Entrar.'; return; }
          ov.hidden = true; resolve();
        });
      }
      $('#lg-in').onclick = function () { go(false); };
      $('#lg-up').onclick = function () { go(true); };
      ov.onkeydown = function (ev) { if (ev.key === 'Enter') go(false); };
    });
  }

  /* ---------- início ---------- */
  async function boot() {
    render();
    var cfg = window.RADAR_CONFIG || {};
    if (cfg.supabaseUrl && cfg.supabaseKey && window.supabase) {
      sbc = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey);
      var ses = (await sbc.auth.getSession()).data.session;
      if (!ses) { await login(); ses = (await sbc.auth.getSession()).data.session; }
      ACCT = ses.user.email || '';
      if (/@(gmail|googlemail)\.com$/i.test(ACCT)) GMAIL = 'https://mail.google.com/mail/?authuser=' + encodeURIComponent(ACCT) + '#';
      $('#acct').textContent = ACCT;
      var out = $('#btn-out'); out.hidden = false;
      out.addEventListener('click', function () { sbc.auth.signOut().then(function () { location.reload(); }); });
      var db = supaStore(sbc, ses.user.id);
      store.db = db; store.col = db.collection('apps'); store.vcol = db.collection('vagas'); store.mode = 'cloud'; subscribeVagas();
      var timer = setTimeout(function () { if (!store.ready) { store.ready = true; store.mode = 'slow'; render(); } }, 10000);
      store.col.onSnapshot(function (snap) {
        clearTimeout(timer);
        apps = snap.docs.map(function (d) { var x = d.data() || {}; x.id = d.id; return x; });
        store.ready = true; store.mode = 'cloud'; render();
      }, function () { clearTimeout(timer); store.ready = true; store.mode = 'error'; render(); });
    } else {
      loadLocal(); loadLocalV(); store.mode = 'local'; store.ready = true; render();
    }
    setupExport();
  }
  boot();

})();
