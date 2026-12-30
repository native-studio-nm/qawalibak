/* Qawalibak reports (بلاغ) — the SAME file runs on the website and inside the
   Android app. The customer taps «بلاغ», writes in a chat window and is told the
   answer is coming; the owner answers from the dashboard and the reply lands here.
   No email, no support tickets: one chat per report. */
(function () {
  var API = 'https://kro-ai.lm8091930.workers.dev/qaw';
  var isLoginPage = /login\.html$/.test(location.pathname);
  var KEY_ANON = 'qaw_rep_key';
  var session = null;
  try { session = JSON.parse(localStorage.getItem('qaw_session') || 'null'); } catch (e) { session = null; }

  function anonKey() {
    var k = '';
    try { k = localStorage.getItem(KEY_ANON) || ''; } catch (e) {}
    if (!/^[a-f0-9]{32}$/.test(k)) {
      k = '';
      for (var i = 0; i < 32; i++) k += '0123456789abcdef'.charAt(Math.floor(Math.random() * 16));
      try { localStorage.setItem(KEY_ANON, k); } catch (e) {}
    }
    return k;
  }

  function authHeaders() {
    var h = { 'Content-Type': 'application/json' };
    if (session && session.token) h.Authorization = 'Bearer ' + session.token;
    return h;
  }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  var css = document.createElement('style');
  css.textContent =
    '#qaw-report-btn{display:inline-flex;align-items:center;gap:6px;background:#181e2c;border:1px solid #303a4e;' +
    'color:#c6f55e;border-radius:999px;padding:6px 12px;font:700 11.5px/1 system-ui,Arial,sans-serif;cursor:pointer}' +
    '#qaw-report-btn:active{transform:scale(.98)}' +
    '#qaw-report-wrap{position:fixed;inset:0;z-index:10000;display:none;align-items:flex-end;background:rgba(4,7,12,.7);' +
    'backdrop-filter:blur(3px)}' +
    '#qaw-report-sheet{width:100%;max-height:88vh;display:flex;flex-direction:column;background:#0f1723;' +
    'border-top:1px solid #26344a;border-radius:18px 18px 0 0;color:#f4f7fb;font:14px/1.6 system-ui,Arial,sans-serif}' +
    '#qaw-report-head{display:flex;align-items:center;gap:10px;padding:14px 16px 8px;border-bottom:1px solid #1c2738}' +
    '#qaw-report-thread{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;min-height:120px}' +
    '.qaw-b{max-width:82%;padding:9px 12px;border-radius:14px;font-size:13px;line-height:1.65;white-space:pre-wrap;word-break:break-word}' +
    '.qaw-b.me{align-self:flex-start;background:#22304a;border:1px solid #2f405d}' +
    '.qaw-b.them{align-self:flex-end;background:#1d2b1a;border:1px solid #37502c;color:#e7ffd6}' +
    '.qaw-bt{display:block;margin-top:4px;font-size:10px;opacity:.55;direction:ltr;text-align:left}' +
    '#qaw-report-note{padding:0 16px 6px;color:#9aa6bf;font-size:11.5px}' +
    '#qaw-report-compose{display:flex;gap:8px;padding:10px 14px 18px;border-top:1px solid #1c2738}' +
    '#qaw-report-text{flex:1;min-height:52px;max-height:120px;resize:none;background:#141d2b;border:1px solid #2b3a51;' +
    'border-radius:12px;color:#f4f7fb;padding:10px 12px;font:13px/1.5 system-ui,Arial,sans-serif}' +
    '#qaw-report-send{padding:0 16px;border-radius:12px;border:0;background:#c6f55e;color:#17210a;font:800 13px/1 system-ui,Arial,sans-serif;cursor:pointer}' +
    '#qaw-report-send:disabled{opacity:.5}';
  (document.head || document.documentElement).appendChild(css);

  var wrap = null, threadBox = null, input = null, sendBtn = null, note = null, status = null;
  var current = null, poll = null;

  function fmt(iso) {
    try {
      var d = new Date(iso);
      var hh = d.getHours(), mm = d.getMinutes();
      return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    } catch (e) { return ''; }
  }

  function build() {
    if (wrap) return wrap;
    wrap = el('div', '');
    wrap.id = 'qaw-report-wrap';
    var sheet = el('div', '');
    sheet.id = 'qaw-report-sheet';
    var head = el('div', '');
    head.id = 'qaw-report-head';
    var t = el('div', 'flex:1;font-weight:900;font-size:16px', 'بلاغ');
    var x = el('button', 'background:#1b2534;border:1px solid #2b3a51;color:#f4f7fb;border-radius:10px;width:32px;height:32px;font-size:15px;cursor:pointer', '×');
    x.onclick = close;
    head.appendChild(t); head.appendChild(x);

    threadBox = el('div', '');
    threadBox.id = 'qaw-report-thread';

    note = el('div', 'padding:0 16px 6px;color:#9aa6bf;font-size:11.5px', '');
    note.id = 'qaw-report-note';

    var compose = el('div', '');
    compose.id = 'qaw-report-compose';
    input = el('textarea', '');
    input.id = 'qaw-report-text';
    input.setAttribute('placeholder', 'اكتب بلاغك');
    sendBtn = el('button', '', 'إرسال');
    sendBtn.id = 'qaw-report-send';
    sendBtn.type = 'button';
    sendBtn.onclick = submit;
    compose.appendChild(input); compose.appendChild(sendBtn);

    sheet.appendChild(head);
    sheet.appendChild(threadBox);
    sheet.appendChild(note);
    sheet.appendChild(compose);
    wrap.appendChild(sheet);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });
    document.body.appendChild(wrap);
    return wrap;
  }

  function bubble(m) {
    var b = el('div', m.from === 'admin' ? 'qaw-b them' : 'qaw-b me');
    b.textContent = m.text;
    var when = el('span', '', (m.from === 'admin' ? 'الدعم · ' : '') + fmt(m.at));
    when.className = 'qaw-bt';
    b.appendChild(when);
    return b;
  }

  function render(rep) {
    threadBox.innerHTML = '';
    if (!rep || !(rep.thread || []).length) {
      threadBox.appendChild(el('div', 'color:#9aa6bf;font-size:12.5px;padding:6px 2px',
        'اكتب بلاغك في الأسفل وسيصل مباشرة إلى فريق قوالبك.'));
      note.textContent = '';
      return;
    }
    (rep.thread || []).forEach(function (m) { threadBox.appendChild(bubble(m)); });
    if (rep.status === 'closed') {
      note.textContent = 'تم إغلاق هذا البلاغ. اكتب رسالة جديدة لفتحه من جديد.';
    } else {
      note.textContent = 'سيتم الرد عليك قريباً — الرد يظهر هنا داخل التطبيق.';
    }
    threadBox.scrollTop = threadBox.scrollHeight;
  }

  function savedId() {
    try { return localStorage.getItem('qaw_rep_id') || ''; } catch (e) { return ''; }
  }
  function saveId(id) {
    try { if (id) localStorage.setItem('qaw_rep_id', id); else localStorage.removeItem('qaw_rep_id'); } catch (e) {}
  }

  // The report id is remembered on this device, so the chat is read straight from
  // that one report: a fresh list would otherwise lag behind the message just sent.
  function load() {
    var key = (session && session.token) ? '' : anonKey();
    var id = savedId();
    var url = id ? (API + '/report?id=' + encodeURIComponent(id) + (key ? '&key=' + key : ''))
                 : (API + '/reports' + (key ? '?key=' + key : ''));
    return fetch(url, { headers: authHeaders() })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (id && res.ok && res.j && res.j.report) {
          current = res.j.report;
          render(current);
          return current;
        }
        if (id) { saveId(''); return load(); }
        var list = (res.j && res.j.reports) || [];
        list.sort(function (a, b) { return String(b.updated).localeCompare(String(a.updated)); });
        current = list.filter(function (r) { return r.status !== 'closed'; })[0] || null;
        if (current) saveId(current.id);
        render(current);
        return current;
      })
      .catch(function () { render(current); });
  }

  function submit() {
    var text = String(input.value || '').trim();
    if (text.length < 3) { note.textContent = 'اكتب بلاغك أولاً'; return; }
    sendBtn.disabled = true;
    sendBtn.textContent = '…';
    var body = { message: text };
    if (!(session && session.token)) body.key = anonKey();
    if (current && current.id && current.status !== 'closed') body.id = current.id;
    fetch(API + '/report', { method: 'POST', headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'إرسال';
        if (!res.ok) { note.textContent = (res.j && res.j.error) || 'تعذّر الإرسال'; return; }
        input.value = '';
        if (res.j && res.j.report) { current = res.j.report; saveId(current.id); render(current); }
        note.textContent = 'تم إرسال بلاغك — سيتم الرد عليك قريباً.';
      })
      .catch(function () {
        sendBtn.disabled = false;
        sendBtn.textContent = 'إرسال';
        note.textContent = 'لا اتصال بالخادم — جرّب مرة أخرى';
      });
  }

  function open() {
    build();
    wrap.style.display = 'flex';
    load();
    if (poll) clearInterval(poll);
    poll = setInterval(function () { if (wrap.style.display === 'flex') load(); }, 12000);
  }

  function close() {
    if (wrap) wrap.style.display = 'none';
    if (poll) { clearInterval(poll); poll = null; }
  }

  function makeButton(where) {
    if (document.getElementById('qaw-report-btn')) return;
    var b = el('button', '', 'بلاغ');
    b.id = 'qaw-report-btn';
    b.type = 'button';
    b.setAttribute('aria-label', 'إرسال بلاغ');
    b.onclick = function (ev) { ev.preventDefault(); open(); };
    where.appendChild(b);
  }

  function attach() {
    if (isLoginPage) {
      // Next to the sign-in buttons, before anyone has an account.
      var start = document.getElementById('start');
      if (start) {
        var row = el('div', 'display:flex;justify-content:center;margin-top:14px');
        makeButton(row);
        start.appendChild(row);
      }
      return;
    }
    var tries = 0;
    (function place() {
      var anchor = document.getElementById('qaw-account-row');
      if (!anchor) {
        if (++tries < 40) return setTimeout(place, 150);
        var head = document.querySelector('header') || document.body;
        var box = el('div', 'padding:8px 15px 0');
        makeButton(box);
        head.parentNode.insertBefore(box, head.nextSibling);
        return;
      }
      var row = el('div', 'display:flex;gap:8px;align-items:center;margin-top:2px');
      makeButton(row);
      anchor.appendChild(row);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
})();

/* ---- «طلباتي»: the buyer's own shelf. After the owner confirms a payment in the
   dashboard, the file appears here and can be downloaded from any device. ---- */
(function () {
  var API = 'https://kro-ai.lm8091930.workers.dev/qaw';
  var session = null;
  try { session = JSON.parse(localStorage.getItem('qaw_session') || 'null'); } catch (e) { session = null; }
  if (!session || !session.token) return;

  var wrap = null, list = null;

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function build() {
    if (wrap) return wrap;
    wrap = el('div', 'position:fixed;inset:0;z-index:10001;display:none;align-items:flex-end;background:rgba(4,7,12,.7);backdrop-filter:blur(3px)');
    var sheet = el('div', 'width:100%;max-height:86vh;display:flex;flex-direction:column;background:#0f1723;' +
      'border-top:1px solid #26344a;border-radius:18px 18px 0 0;color:#f4f7fb;font:14px/1.6 system-ui,Arial,sans-serif');
    var head = el('div', 'display:flex;align-items:center;gap:10px;padding:14px 16px 8px;border-bottom:1px solid #1c2738');
    head.appendChild(el('div', 'flex:1;font-weight:900;font-size:16px', 'طلباتي'));
    var x = el('button', 'background:#1b2534;border:1px solid #2b3a51;color:#f4f7fb;border-radius:10px;width:32px;height:32px;font-size:15px;cursor:pointer', '×');
    x.onclick = function () { wrap.style.display = 'none'; };
    head.appendChild(x);
    list = el('div', 'flex:1;overflow:auto;padding:10px 14px 18px');
    sheet.appendChild(head);
    sheet.appendChild(list);
    wrap.appendChild(sheet);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) wrap.style.display = 'none'; });
    document.body.appendChild(wrap);
    return wrap;
  }

  function statusText(o) {
    if (o.paid) return 'مدفوع ✓';
    if (o.status === 'review') return 'بانتظار تأكيد الدفع';
    if (o.status === 'canceled') return 'ملغى';
    return 'بانتظار التحويل';
  }

  function paint(orders) {
    list.innerHTML = '';
    if (!orders.length) {
      list.appendChild(el('div', 'color:#9aa6bf;font-size:12.5px;padding:8px 2px',
        'لا طلبات بعد. أي قالب تشتريه يظهر هنا مع رابط تحميله.'));
      return;
    }
    orders.forEach(function (o) {
      var row = el('div', 'background:#131d2a;border:1px solid #223046;border-radius:12px;padding:11px;margin-bottom:9px');
      row.appendChild(el('div', 'font-weight:800;font-size:13.5px', o.title || 'قالب'));
      row.appendChild(el('div', 'color:#9aa6bf;font-size:11.5px;direction:ltr;text-align:left', o.id + ' · ' + (o.amount || 0) + '$'));
      var st = el('div', 'font-size:11.5px;margin-top:3px;color:' + (o.paid ? '#c6f55e' : '#ffb86b'), statusText(o));
      row.appendChild(st);
      if (o.paid && o.downloadUrl) {
        var b = el('button', 'width:100%;margin-top:8px;padding:11px;border:none;border-radius:10px;' +
          'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:13px;cursor:pointer',
          'تحميل الموقع (متبقي ' + o.downloadsLeft + ')');
        b.onclick = function () { window.location.href = o.downloadUrl; };
        row.appendChild(b);
        if (o.infoUrl) {
          var i2 = el('button', 'width:100%;margin-top:7px;padding:10px;border:1px solid #2b3a51;border-radius:10px;' +
            'background:#1b2534;color:#f4f7fb;font-weight:800;font-size:12.5px;cursor:pointer',
            'تحميل التعليمات (ZIP)');
          i2.onclick = function () { window.location.href = o.infoUrl; };
          row.appendChild(i2);
        }
      } else if (o.paid) {
        row.appendChild(el('div', 'color:#ffb86b;font-size:11.5px;margin-top:6px', 'استُخدمت مرات التحميل المسموحة.'));
      } else {
        row.appendChild(el('div', 'color:#9aa6bf;font-size:11.5px;margin-top:6px',
          'بعد تأكيد الدفع من المتجر يظهر زر التحميل هنا تلقائياً.'));
      }
      list.appendChild(row);
    });
  }

  function open() {
    build();
    wrap.style.display = 'flex';
    list.innerHTML = '<div style="color:#9aa6bf;font-size:12.5px;padding:8px 2px">جارٍ التحميل…</div>';
    fetch(API + '/myorders', { headers: { Authorization: 'Bearer ' + session.token } })
      .then(function (r) { return r.json(); })
      .then(function (j) { paint((j && j.orders) || []); })
      .catch(function () { list.innerHTML = '<div style="color:#ff9a9a;font-size:12.5px">لا اتصال بالخادم</div>'; });
  }

  function attach() {
    if (/login\.html$/.test(location.pathname)) return;
    var tries = 0;
    (function place() {
      var anchor = document.getElementById('qaw-account-row');
      if (!anchor) { if (++tries < 40) return setTimeout(place, 150); return; }
      if (document.getElementById('qaw-orders-btn')) return;
      var row = el('div', 'display:flex;gap:8px;align-items:center;margin-top:2px');
      var b = el('button', '', 'طلباتي');
      b.id = 'qaw-orders-btn';
      b.type = 'button';
      b.style.cssText = 'display:inline-flex;align-items:center;background:#181e2c;border:1px solid #303a4e;' +
        'color:#f4f7fb;border-radius:999px;padding:6px 12px;font:700 11.5px/1 system-ui,Arial,sans-serif;cursor:pointer';
      b.onclick = function (ev) { ev.preventDefault(); open(); };
      row.appendChild(b);
      anchor.appendChild(row);
    })();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
})();
