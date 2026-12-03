(function () {
  'use strict';

  var nav = document.getElementById('mobile-bottom-nav');
  var drawer = document.getElementById('mobile-drawer');
  var backdrop = document.querySelector('.mobile-drawer-backdrop');
  var menuButton = document.querySelector('[data-mobile-menu]');
  var fab = document.getElementById('mobile-fab');
  if (!nav || !drawer || !backdrop || !menuButton) return;

  var lastFocus = null;
  var edgeStartX = null;
  var edgeStartY = null;
  var edgeStartSide = null;

  function isMobile() { return window.matchMedia('(max-width: 768px)').matches; }
  function focusables() {
    return Array.prototype.filter.call(drawer.querySelectorAll('a[href],button:not([disabled])'), function (el) {
      return el.offsetParent !== null;
    });
  }
  function syncNav(view) {
    nav.querySelectorAll('[data-mobile-nav]').forEach(function (button) {
      var active = button.getAttribute('data-mobile-nav') === view;
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  }
  function setView(view) {
    var button = document.querySelector('[data-view="' + view + '"]');
    if (button) button.click();
    syncNav(view);
    var target = view === 'vagas' ? document.getElementById('vagas-view') : document.getElementById('cand-view');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function openDrawer() {
    if (!isMobile()) return;
    lastFocus = document.activeElement;
    drawer.hidden = false;
    backdrop.hidden = false;
    drawer.setAttribute('aria-hidden', 'false');
    menuButton.setAttribute('aria-expanded', 'true');
    document.body.classList.add('lock');
    var first = focusables()[0];
    if (first) setTimeout(function () { first.focus(); }, 0);
  }
  function closeDrawer(restoreFocus) {
    drawer.hidden = true;
    backdrop.hidden = true;
    drawer.setAttribute('aria-hidden', 'true');
    menuButton.setAttribute('aria-expanded', 'false');
    if (!document.querySelector('.ov:not([hidden])')) document.body.classList.remove('lock');
    if (restoreFocus !== false && lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }
  function clickId(id) {
    var el = document.getElementById(id);
    if (el && !el.hidden) el.click();
  }

  nav.addEventListener('click', function (event) {
    var button = event.target.closest('[data-mobile-nav]');
    if (!button) return;
    var view = button.getAttribute('data-mobile-nav');
    if (view === 'prazos') {
      var title = document.getElementById('dl-title');
      if (title) title.scrollIntoView({ behavior: 'smooth', block: 'start' });
      syncNav('prazos');
      return;
    }
    setView(view);
  });
  menuButton.addEventListener('click', openDrawer);
  backdrop.addEventListener('click', closeDrawer);
  drawer.querySelectorAll('[data-mobile-close]').forEach(function (el) { el.addEventListener('click', closeDrawer); });
  if (fab) fab.addEventListener('click', function () { clickId('btn-new'); });

  drawer.addEventListener('click', function (event) {
    var action = event.target.closest('[data-mobile-action]');
    if (!action) return;
    var name = action.getAttribute('data-mobile-action');
    if (name === 'guide') clickId('btn-guide');
    if (name === 'gmail') {
      var gmail = document.getElementById('gm-title');
      if (gmail) gmail.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (name === 'calendar') clickId('btn-ics');
    if (name === 'export') clickId('btn-export');
    if (name === 'import') clickId('btn-import');
    if (name === 'logout') clickId('btn-out');
    closeDrawer(false);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !drawer.hidden) closeDrawer();
    if (event.key !== 'Tab' || drawer.hidden) return;
    var list = focusables();
    if (!list.length) return;
    var first = list[0], last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });

  document.addEventListener('touchstart', function (event) {
    if (!isMobile() || !event.touches.length) return;
    edgeStartX = event.touches[0].clientX;
    edgeStartY = event.touches[0].clientY;
    edgeStartSide = edgeStartX < 24 ? 'left' : (edgeStartX > window.innerWidth - 24 ? 'right' : null);
  }, { passive: true });
  document.addEventListener('touchend', function (event) {
    if (!isMobile() || edgeStartX === null || !event.changedTouches.length) return;
    var touch = event.changedTouches[0], dx = touch.clientX - edgeStartX, dy = touch.clientY - edgeStartY;
    if (Math.abs(dy) < 80 && edgeStartSide === 'right' && dx < -70) openDrawer();
    if (Math.abs(dy) < 80 && edgeStartSide === 'left' && dx > 70) openDrawer();
    if (Math.abs(dy) < 80 && !drawer.hidden && ((edgeStartSide === 'right' && dx > 70) || (edgeStartSide === 'left' && dx < -70))) closeDrawer();
    edgeStartX = null;
    edgeStartY = null;
    edgeStartSide = null;
  }, { passive: true });

  document.addEventListener('click', function (event) {
    var view = event.target.closest && event.target.closest('[data-view]');
    if (view) syncNav(view.getAttribute('data-view'));
  });

  syncNav('cand');
})();
