/* Qawalibak USDT checkout — the SAME file runs on the site and inside the app.
   The buyer picks a template, gets the wallet address, the exact amount and a QR
   code, pays, then sends the transaction hash. Nothing is marked paid by code:
   the owner confirms each order in the developer dashboard. */
(function () {
  var API = 'https://kro-ai.lm8091930.workers.dev/qaw';
  var cfg = { ready: false, network: 'TRC20 (TRON)', priceUsd: 5 };
  var session = null;
  try { session = JSON.parse(localStorage.getItem('qaw_session') || 'null'); } catch (e) { session = null; }

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function cardTitle(card) {
    var h = card.querySelector('h3, h2, .card-title, strong');
    return (h ? h.textContent : '').trim().slice(0, 90) || 'قالب';
  }
  function cardId(card) {
    var o = card.querySelector('[data-open]');
    return o ? String(o.getAttribute('data-open')) : '';
  }

  // ---------------- modal ----------------
  var modal = null;
  function buildModal() {
    if (modal) return modal;
    modal = el('div', 'position:fixed;inset:0;z-index:9999;display:none;align-items:flex-end;' +
      'background:rgba(4,7,12,.72);backdrop-filter:blur(4px);');
    var sheet = el('div', 'width:100%;max-height:92vh;overflow:auto;background:#0f1723;' +
      'border-top:1px solid #26344a;border-radius:18px 18px 0 0;padding:18px 16px 26px;' +
      'color:#f4f7fb;font:14px/1.6 system-ui,Arial,sans-serif;box-sizing:border-box;');
    sheet.id = 'qaw-pay-sheet';
    modal.appendChild(sheet);
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    document.body.appendChild(modal);
    return modal;
  }
  function close() { if (modal) modal.style.display = 'none'; }

  function sheetHTML(html) {
    if (!modal) buildModal();
    var s = document.getElementById('qaw-pay-sheet');
    s.innerHTML = '';
    var head = el('div', 'display:flex;align-items:center;gap:10px;margin-bottom:6px');
    var t = el('div', 'flex:1;font-weight:900;font-size:17px', 'الدفع بـ USDT');
    var x = el('button', 'background:#1b2534;border:1px solid #2b3a51;color:#f4f7fb;border-radius:10px;' +
      'width:34px;height:34px;font-size:16px;cursor:pointer', '×');
    x.onclick = close;
    head.appendChild(t); head.appendChild(x);
    s.appendChild(head);
    if (html) s.insertAdjacentHTML('beforeend', html);
    modal.style.display = 'flex';
    return s;
  }

  var STEPS = 'display:flex;gap:6px;margin:10px 0 14px';
  function steps(n) {
    var w = el('div', STEPS);
    ['المبلغ', 'التحويل', 'الإثبات'].forEach(function (label, i) {
      var b = el('div', 'flex:1;text-align:center;font-size:11px;padding:5px 0;border-radius:8px;' +
        (i + 1 <= n ? 'background:rgba(198,245,94,.15);color:#c6f55e;font-weight:800' : 'background:#131d2a;color:#7f8ca1'),
        label);
      w.appendChild(b);
    });
    return w;
  }

  function fmt(n) { return (Math.round(n * 100) / 100).toString(); }

  function step1(card) {
    var s = sheetHTML();
    s.appendChild(steps(1));
    var title = cardTitle(card);
    s.appendChild(el('div', 'font-size:13px;color:#9aa6bf', 'القالب: ' + title));
    var amount = cfg.priceUsd;
    s.appendChild(el('div', 'font-size:34px;font-weight:900;color:#c6f55e;margin:8px 0 2px;direction:ltr;text-align:left',
      fmt(amount) + ' USDT'));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf', 'شبكة ' + cfg.network + ' — 1 USDT = 1 دولار'));
    var b = el('button', 'width:100%;margin-top:16px;padding:14px;border:none;border-radius:12px;' +
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'متابعة للتحويل');
    b.onclick = function () { step2(card, title, amount); };
    s.appendChild(b);
  }

  function step2(card, title, amount) {
    var s = sheetHTML();
    s.appendChild(steps(2));
    var loading = el('div', 'text-align:center;color:#9aa6bf;padding:24px 0', 'جارٍ تجهيز الطلب…');
    s.appendChild(loading);
    fetch(API + '/order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateId: cardId(card), title: title,
        email: session && session.email ? session.email : '',
        name: session && session.name ? session.name : ''
      })
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok || !res.j.order) {
          loading.textContent = res.j.error || 'تعذّر إنشاء الطلب';
          loading.style.color = '#ff9a9a';
          return;
        }
        renderTransfer(res.j.order);
      })
      .catch(function () { loading.textContent = 'لا اتصال بالخادم'; loading.style.color = '#ff9a9a'; });
  }

  function renderTransfer(order) {
    var s = sheetHTML();
    s.appendChild(steps(2));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf', 'رقم الطلب: ' + order.id));
    s.appendChild(el('div', 'font-size:30px;font-weight:900;color:#c6f55e;margin:6px 0;direction:ltr;text-align:left',
      fmt(order.amount) + ' USDT'));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf;margin-bottom:10px', 'أرسل هذا المبلغ بالضبط على شبكة ' + order.network));

    var qrBox = el('div', 'background:#fff;border-radius:14px;padding:10px;width:190px;height:190px;margin:0 auto 12px;display:flex;' +
      'align-items:center;justify-content:center');
    try {
      if (typeof qrcode === 'function') {
        var q = qrcode(0, 'M');
        q.addData(order.address);
        q.make();
        qrBox.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2 });
      }
    } catch (e) {}
    s.appendChild(qrBox);

    var addr = el('div', 'direction:ltr;text-align:left;word-break:break-all;background:#131d2a;border:1px solid #2b3a51;' +
      'border-radius:12px;padding:10px;font-size:12px;color:#c6f55e;user-select:text;-webkit-user-select:text', order.address);
    s.appendChild(addr);
    var copy = el('button', 'width:100%;margin-top:8px;padding:11px;border:1px solid #2b3a51;border-radius:10px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;font-size:13px;cursor:pointer', 'نسخ العنوان');
    copy.onclick = function () {
      try {
        if (navigator.clipboard) navigator.clipboard.writeText(order.address);
        else {
          var t = document.createElement('textarea');
          t.value = order.address; document.body.appendChild(t); t.select();
          document.execCommand('copy'); document.body.removeChild(t);
        }
        copy.textContent = 'تم النسخ ✓';
      } catch (e) { copy.textContent = 'انسخ العنوان يدوياً'; }
    };
    s.appendChild(copy);

    var next = el('button', 'width:100%;margin-top:14px;padding:14px;border:none;border-radius:12px;' +
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'أرسلت التحويل — أدخل رقم العملية');
    next.onclick = function () { step3(order); };
    s.appendChild(next);
  }

  function step3(order) {
    var s = sheetHTML();
    s.appendChild(steps(3));
    s.appendChild(el('div', 'font-size:13px;color:#9aa6bf;margin-bottom:8px',
      'الصق رقم عملية التحويل (TxID) من محفظتك — يظهر في تفاصيل التحويل بعد الإرسال.'));
    var input = el('input', 'width:100%;box-sizing:border-box;padding:13px;border-radius:12px;border:1px solid #2b3a51;' +
      'background:#131d2a;color:#f4f7fb;font-size:13px;direction:ltr;text-align:left');
    input.id = 'qaw-tx';
    input.placeholder = 'TxID';
    s.appendChild(input);
    var err = el('div', 'color:#ff9a9a;font-size:12px;min-height:18px;margin-top:6px');
    s.appendChild(err);
    var send = el('button', 'width:100%;padding:14px;border:none;border-radius:12px;' +
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'إرسال الإثبات');
    send.onclick = function () {
      var tx = input.value.trim();
      if (tx.length < 8) { err.textContent = 'رقم العملية قصير جداً — انسخه كاملاً'; return; }
      send.disabled = true;
      send.textContent = 'جارٍ الإرسال…';
      fetch(API + '/order/proof', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: order.id, txHash: tx })
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) {
            send.disabled = false; send.textContent = 'إرسال الإثبات';
            err.textContent = res.j.error || 'تعذّر الإرسال';
            return;
          }
          done(order, tx);
        })
        .catch(function () {
          send.disabled = false; send.textContent = 'إرسال الإثبات';
          err.textContent = 'لا اتصال بالخادم';
        });
    };
    s.appendChild(send);
  }

  function done(order, tx) {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;font-size:38px;margin:6px 0', '✓'));
    s.appendChild(el('div', 'text-align:center;font-weight:900;font-size:17px;color:#c6f55e', 'وصلنا إثبات التحويل'));
    s.appendChild(el('div', 'text-align:center;color:#9aa6bf;font-size:12.5px;margin-top:6px',
      'طلبك رقم ' + order.id + ' الآن قيد المراجعة. بعد التأكد من التحويل على الشبكة يُفتح لك القالب.'));
    var b = el('button', 'width:100%;margin-top:16px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'إغلاق');
    b.onclick = close;
    s.appendChild(b);
  }

  function notReady() {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;padding:18px 4px;color:#9aa6bf;font-size:13px',
      'الدفع بـ USDT قيد التفعيل — لم يُضبط عنوان المحفظة بعد. سيظهر هنا العنوان والمبلغ ورمز QR بمجرد تفعيله.'));
    var b = el('button', 'width:100%;margin-top:8px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'تمام');
    b.onclick = close;
    s.appendChild(b);
  }

  // ---------------- buttons on cards ----------------
  function addButtons() {
    var cards = document.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var actions = card.querySelector('.actions');
      if (!actions || actions.querySelector('.pay-usdt')) continue;
      var b = el('button', '', cfg.ready ? 'ادفع USDT' : 'USDT قريباً');
      b.type = 'button';
      b.className = 'secondary pay-usdt';
      b.style.cssText = 'cursor:pointer;font-weight:700;';
      if (!cfg.ready) b.style.opacity = '.55';
      b.onclick = function (ev) {
        ev.preventDefault();
        if (!cfg.ready) { notReady(); return; }
        step1(ev.currentTarget.closest('.card'));
      };
      actions.appendChild(b);
    }
  }

  function boot() {
    addButtons();
    new MutationObserver(function () { addButtons(); })
      .observe(document.documentElement, { subtree: true, childList: true });
    fetch(API + '/pay').then(function (r) { return r.json(); }).then(function (j) {
      cfg = { ready: !!j.ready, network: j.network || cfg.network, priceUsd: Number(j.priceUsd) || cfg.priceUsd };
      var btns = document.querySelectorAll('.pay-usdt');
      for (var i = 0; i < btns.length; i++) {
        btns[i].textContent = cfg.ready ? 'ادفع USDT' : 'USDT قريباً';
        btns[i].style.opacity = cfg.ready ? '1' : '.55';
      }
    }).catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
