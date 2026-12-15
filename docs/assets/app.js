// Скрипт сайта словаря. Без зависимостей. Вставка данных в DOM — только через textContent.
(function () {
  'use strict';

  var LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  var STORE_KEY = 'vocable.lang';

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { /* localStorage может быть недоступен */ }
    return null;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function collator(lang) {
    try { return new Intl.Collator(lang); } catch (e) { return new Intl.Collator(); }
  }

  function loadWords(root) {
    return fetch(root + 'words.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('words.json: ' + r.status);
      return r.json();
    });
  }

  // ---------- главная ----------

  // Строка списка: слово — ссылка на страницу; перевод и уровень скрыты, открываются по клику.
  function wordItem(w, root) {
    var li = el('li', 'word-row');
    var a = el('a', 'word-link');
    a.href = root + encodeURIComponent(w.lang) + '/' + encodeURIComponent(w.slug) + '/';
    a.appendChild(el('strong', null, w.word));
    if (w.image) {
      a.appendChild(document.createTextNode(' '));
      var pic = el('span', 'pic', '🖼');
      pic.title = 'Есть картинка';
      a.appendChild(pic);
    }
    li.appendChild(a);
    var hint = el('button', 'reveal');
    hint.type = 'button';
    hint.title = 'Показать перевод';
    hint.setAttribute('aria-expanded', 'false');
    hint.appendChild(el('span', 'tr', w.translation));
    if (w.cefr) {
      hint.appendChild(document.createTextNode(' '));
      hint.appendChild(el('span', 'badge cefr-' + w.cefr, w.cefr));
    }
    hint.addEventListener('click', function () {
      var open = hint.getAttribute('aria-expanded') !== 'true';
      hint.setAttribute('aria-expanded', String(open));
      hint.title = open ? 'Скрыть перевод' : 'Показать перевод';
    });
    li.appendChild(hint);
    return li;
  }

  function levelIndex(c) {
    var i = LEVELS.indexOf(c);
    return i < 0 ? LEVELS.length : i;
  }

  function initIndex(app, data) {
    var root = app.getAttribute('data-root') || '';
    var langs = data.languages || [];
    var words = data.words || [];
    var state = { lang: store(STORE_KEY), query: '', sort: 'alpha' };
    if (!langs.some(function (l) { return l.code === state.lang; })) {
      state.lang = langs.length ? langs[0].code : '';
    }

    var tabs = el('div', 'tabs');
    var controls = el('div', 'controls');
    var search = el('input');
    search.type = 'search';
    search.placeholder = 'Поиск: слово или перевод';
    search.setAttribute('aria-label', 'Поиск');
    var clear = el('button', 'clear', '✕');
    clear.type = 'button';
    clear.title = 'Очистить';
    clear.setAttribute('aria-label', 'Очистить поиск');
    clear.hidden = true;
    var searchBox = el('span', 'search');
    searchBox.appendChild(search);
    searchBox.appendChild(clear);
    var sort = el('select');
    sort.setAttribute('aria-label', 'Сортировка');
    [['alpha', 'по алфавиту'], ['new', 'новые сначала'], ['level', 'по уровню']].forEach(function (o) {
      var opt = el('option', null, o[1]);
      opt.value = o[0];
      sort.appendChild(opt);
    });
    controls.appendChild(searchBox);
    controls.appendChild(sort);
    var count = el('p', 'count');
    var list = el('div', 'list');
    app.appendChild(tabs);
    app.appendChild(controls);
    app.appendChild(count);
    app.appendChild(list);

    function renderTabs() {
      tabs.textContent = '';
      langs.forEach(function (l) {
        var b = el('button', null, (l.flag ? l.flag + ' ' : '') + l.name);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(l.code === state.lang));
        b.addEventListener('click', function () {
          state.lang = l.code;
          store(STORE_KEY, l.code);
          renderTabs();
          renderList();
        });
        tabs.appendChild(b);
      });
    }

    function matches(w, q) {
      if (!q) return true;
      // slug — латиница без диакритики: «suo» находит «šuo»
      var hay = [w.word, w.slug, w.translation].concat(w.ru || []).join('\n').toLowerCase();
      return hay.indexOf(q) >= 0;
    }

    function group(title, items) {
      var frag = document.createDocumentFragment();
      if (title) frag.appendChild(el('h2', 'letter', title));
      var ul = el('ul', 'words');
      items.forEach(function (w) { ul.appendChild(wordItem(w, root)); });
      frag.appendChild(ul);
      return frag;
    }

    function renderList() {
      var col = collator(state.lang);
      var q = state.query.trim().toLowerCase();
      var items = words.filter(function (w) { return w.lang === state.lang && matches(w, q); });
      var byAlpha = function (a, b) { return col.compare(a.word, b.word); };
      list.textContent = '';
      count.textContent = 'Слов: ' + items.length;
      if (!items.length) {
        list.appendChild(el('p', 'empty', 'Ничего не найдено.'));
        return;
      }
      if (state.sort === 'new') {
        items.sort(function (a, b) {
          return a.created < b.created ? 1 : a.created > b.created ? -1 : byAlpha(a, b);
        });
        list.appendChild(group('', items));
      } else if (state.sort === 'level') {
        items.sort(function (a, b) { return levelIndex(a.cefr) - levelIndex(b.cefr) || byAlpha(a, b); });
        var cur = null, bucket = [];
        items.forEach(function (w) {
          var key = w.cefr || '—';
          if (key !== cur && bucket.length) { list.appendChild(group(cur, bucket)); bucket = []; }
          cur = key;
          bucket.push(w);
        });
        list.appendChild(group(cur, bucket));
      } else {
        items.sort(byAlpha);
        var letter = null, part = [];
        items.forEach(function (w) {
          var ch = (w.word.charAt(0) || '#').toLocaleUpperCase(state.lang);
          if (ch !== letter && part.length) { list.appendChild(group(letter, part)); part = []; }
          letter = ch;
          part.push(w);
        });
        list.appendChild(group(letter, part));
      }
    }

    function setQuery(v) {
      search.value = v;
      state.query = v;
      clear.hidden = !v;
      renderList();
    }
    search.addEventListener('input', function () { setQuery(search.value); });
    search.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && search.value) { e.preventDefault(); setQuery(''); }
    });
    clear.addEventListener('click', function () { setQuery(''); search.focus(); });
    sort.addEventListener('change', function () { state.sort = sort.value; renderList(); });

    renderTabs();
    renderList();
    var stat = document.getElementById('static-list');
    if (stat) stat.remove();
    app.hidden = false;
  }

  // ---------- страница слова: соседи ----------

  function initNeighbors(nav, data) {
    var lang = nav.getAttribute('data-lang');
    var slug = nav.getAttribute('data-slug');
    var col = collator(lang);
    var items = (data.words || []).filter(function (w) { return w.lang === lang; });
    items.sort(function (a, b) { return col.compare(a.word, b.word); });
    var i = items.findIndex(function (w) { return w.slug === slug; });
    if (i < 0) return;
    function link(w, cls, label) {
      var a = el('a', cls, label);
      a.href = '../' + encodeURIComponent(w.slug) + '/';
      nav.appendChild(a);
    }
    if (i > 0) link(items[i - 1], 'prev', '← ' + items[i - 1].word);
    if (i < items.length - 1) link(items[i + 1], 'next', items[i + 1].word + ' →');
  }

  function main() {
    var app = document.getElementById('app');
    var nav = document.querySelector('.neighbors');
    if (!app && !nav) return;
    var root = app ? (app.getAttribute('data-root') || '') : '../../';
    loadWords(root).then(function (data) {
      if (app) initIndex(app, data);
      else initNeighbors(nav, data);
    }).catch(function () { /* страница остаётся рабочей без words.json */ });
  }

  main();
})();
