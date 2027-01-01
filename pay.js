/* Qawalibak USDT checkout — the SAME file runs on the site and inside the app.
   The buyer picks a template, gets the wallet address, the exact amount and a QR
   code, pays, then sends the transaction hash. Nothing is marked paid by code:
   the owner confirms each order in the developer dashboard. */
(function () {
  var API = 'https://kro-ai.lm8091930.workers.dev/qaw';
  var cfg = { ready: false, network: 'TRC20 (TRON)', priceUsd: 10, bcp: false };
  var priceMap = { free: [], prices: {} };
  var priced = false;
  var session = null;
  try { session = JSON.parse(localStorage.getItem('qaw_session') || 'null'); } catch (e) { session = null; }
  window.__qawToken = (session && session.token) || '';

  // The catalogue's own address. Inside the APK the page is loaded from the bundle,
  // so a relative link leads nowhere: every file link becomes absolute here.
  var SITE = 'https://native-studio-nm.github.io/qawalibak/';
  var IN_APP = !!(window.QawNative && (window.QawNative.downloadNamed || window.QawNative.download));

  function absolute(href) {
    if (!href) return '';
    if (/^(https?:|mailto:|tel:|#|javascript:)/i.test(href)) return href;
    return SITE + href.replace(/^\.?\//, '');
  }

  // One download path for both builds: the app saves the file itself, the browser
  // just follows the link. openUrl is the second file (the site you can open now).
  function deliver(url, name, openUrl) {
    if (window.QawNative && window.QawNative.downloadNamed) {
      window.QawNative.downloadNamed(url, name || '', openUrl || '');
      return true;
    }
    if (window.QawNative && window.QawNative.download) {
      window.QawNative.download(url);
      return true;
    }
    if (openUrl) { try { window.open(openUrl, '_blank', 'noopener'); } catch (e) {} }
    window.location.href = url;
    return true;
  }

  var FREE_CSS = '#qaw-free-style{}' +
    '.card.is-free{border-color:#5f7d33}' +
    '.card .free-flag{position:absolute;inset-inline-start:10px;top:10px;z-index:3;display:inline-flex;' +
      'align-items:center;gap:5px;padding:5px 11px;border-radius:999px;background:#c6f55e;color:#101a05;' +
      'font:900 12px/1 system-ui,Arial,sans-serif;letter-spacing:.2px;' +
      'box-shadow:0 6px 16px rgba(2,5,7,.45),0 0 0 1px rgba(255,255,255,.25) inset;pointer-events:none}' +
    '.card .free-flag::before{content:"✓";font-size:11px}' +
    '.card .actions a.download.is-free-btn{background:#c6f55e;border-color:#c6f55e;color:#101a05;font-weight:900;' +
      'box-shadow:0 4px 12px rgba(198,245,94,.25)}' +
    '.card .actions a.download.is-free-btn:hover{background:#d3ff77;border-color:#d3ff77;color:#101a05}';

  function injectFreeStyle() {
    if (document.getElementById('qaw-free-style')) return;
    var st = document.createElement('style');
    st.id = 'qaw-free-style';
    st.textContent = FREE_CSS;
    document.head.appendChild(st);
  }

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

  function cardSlug(card) {
    var dl = card.querySelector('a.download');
    var href = dl ? (dl.getAttribute('href') || '') : '';
    var m = href.match(/([^/]+?)-website\.zip$/);
    if (m) return m[1];
    if (href && /^https?:/.test(href)) {
      var m2 = href.match(/\/([^/]+)\.html$/);
      if (m2) return m2[1].replace(/^rebuild-/, '');
    }
    return '';
  }

  function priceOf(card) {
    // The slug is remembered before the paywall rewrites the download link, so a
    // paid card keeps its own tier price instead of falling back to the default.
    var slug = card.getAttribute('data-slug') || cardSlug(card);
    if (slug && priceMap.free.indexOf(slug) !== -1) return 0;
    if (slug && typeof priceMap.prices[slug] === 'number') return priceMap.prices[slug];
    return cfg.priceUsd;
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
    ['المبلغ', 'التحويل', 'التأكيد'].forEach(function (label, i) {
      var b = el('div', 'flex:1;text-align:center;font-size:11px;padding:5px 0;border-radius:8px;' +
        (i + 1 <= n ? 'background:rgba(198,245,94,.15);color:#c6f55e;font-weight:800' : 'background:#131d2a;color:#7f8ca1'),
        label);
      w.appendChild(b);
    });
    return w;
  }

  function fmt(n) { return (Math.round(n * 100) / 100).toString(); }

  function step1(card, price) {
    var s = sheetHTML();
    s.appendChild(steps(1));
    var title = cardTitle(card);
    s.appendChild(el('div', 'font-size:13px;color:#9aa6bf', 'القالب: ' + title));
    var amount = typeof price === 'number' ? price : priceOf(card);
    s.appendChild(el('div', 'font-size:34px;font-weight:900;color:#c6f55e;margin:8px 0 2px;direction:ltr;text-align:left',
      fmt(amount) + ' USDT'));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf', 'الدفع بعملة USDT — 1 USDT = 1 دولار'));

    // The buyer picks how the payment is confirmed: instantly by the gateway, or by
    // the store's own review. Both end with the same download.
    s.appendChild(el('div', 'font-size:12.5px;color:#f4f7fb;font-weight:800;margin:14px 0 6px', 'طريقة الدفع'));
    // Two rails only, and USDT (openbcp) is the one selected first: the buyer either
    // pays on the provider's hosted page or transfers and waits for the store.
    var mode = cfg.bcp ? 'bcp' : 'manual';
    var opts = el('div', 'display:flex;flex-direction:column;gap:8px');
    function option(value, title, sub) {
      var o = el('div', 'border:1px solid #2b3a51;border-radius:12px;padding:11px 12px;cursor:pointer;background:#131d2a');
      var t = el('div', 'font-weight:800;font-size:13.5px', title);
      var d = el('div', 'font-size:11.5px;color:#9aa6bf;margin-top:2px', sub);
      o.appendChild(t); o.appendChild(d);
      o.onclick = function () {
        mode = value;
        [].forEach.call(opts.children, function (c) {
          c.style.borderColor = '#2b3a51';
          c.style.background = '#131d2a';
        });
        o.style.borderColor = '#c6f55e';
        o.style.background = '#17220f';
      };
      opts.appendChild(o);
      return o;
    }
    var first = null;
    if (cfg.bcp) {
      first = option('bcp', 'دفع USDT — شبكة BNB (BEP-20)', 'صفحة دفع آمنة — يُفتح التحميل تلقائياً بعد التحويل');
    }
    var manual = option('manual', 'دفع يدوي — شبكة TRC20', 'ترسل التحويل، وتؤكده الإدارة، ثم يظهر زر التحميل');
    first = first || manual;
    first.style.borderColor = '#c6f55e';
    first.style.background = '#17220f';
    s.appendChild(opts);

    var b = el('button', 'width:100%;margin-top:16px;padding:14px;border:none;border-radius:12px;' +
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'متابعة للتحويل');
    b.onclick = function () { step2(card, title, amount, mode); };
    s.appendChild(b);
  }

  function step2(card, title, amount, mode) {
    var s = sheetHTML();
    s.appendChild(steps(2));
    var loading = el('div', 'text-align:center;color:#9aa6bf;padding:24px 0', 'جارٍ تجهيز الطلب…');
    s.appendChild(loading);
    fetch(API + '/order', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        templateId: cardId(card), slug: cardSlug(card) || card.getAttribute('data-slug') || '', title: title,
        mode: mode === 'manual' ? 'manual' : (mode === 'bcp' ? 'bcp' : 'auto'),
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

  // openbcp orders are paid on the provider's own hosted page. The webhook is what
  // unlocks the file, so the buyer can close the app and still get it by email and
  // in «طلباتي» — the poller keeps running in case they come back here.
  function renderHosted(order) {
    var s = sheetHTML();
    s.appendChild(steps(2));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf', 'رقم الطلب: ' + order.id));
    s.appendChild(el('div', 'font-size:30px;font-weight:900;color:#c6f55e;margin:6px 0;direction:ltr;text-align:left',
      fmt(order.payAmount || order.amount) + ' USDT'));
    s.appendChild(el('div', 'font-size:12px;color:#9aa6bf;margin-bottom:12px',
      'شبكة BNB (BEP-20) — صفحة الدفع عند المزوّد تعرض العنوان ورمز QR والعدّاد.'));
    var open = el('button', 'width:100%;padding:14px;border:none;border-radius:12px;' +
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'افتح صفحة الدفع');
    open.onclick = function () {
      var url = order.paymentUrl;
      try { var w = window.open(url, '_blank'); if (!w) window.location.href = url; }
      catch (e) { window.location.href = url; }
      open.textContent = 'فتحنا الصفحة — بعد التحويل يرجع زر التحميل هنا';
    };
    s.appendChild(open);
    s.appendChild(el('div', 'font-size:11.5px;color:#9aa6bf;margin-top:8px;line-height:1.7',
      'إذا انسدّت الصفحة: انسخ هذا الرابط وافتحه في المتصفح.'));
    var link = el('div', 'direction:ltr;text-align:left;word-break:break-all;background:#131d2a;border:1px solid #2b3a51;' +
      'border-radius:12px;padding:10px;font-size:11px;color:#c6f55e;user-select:text;-webkit-user-select:text;margin-top:4px',
      order.paymentUrl);
    s.appendChild(link);
    var zone = el('div', 'margin-top:14px');
    s.appendChild(zone);
    var b = el('button', 'width:100%;margin-top:10px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'إغلاق');
    b.onclick = close;
    s.appendChild(b);
    watch(order, zone);
  }

  function renderTransfer(order) {
    if (order.paymentUrl) { renderHosted(order); return; }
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
      'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer', 'أتممت التحويل — تحقق الآن');
    next.onclick = function () { waiting(order); };
    s.appendChild(next);
  }

  // Verification is automatic: the gateway's own callback marks the order paid and
  // the download unlocks here. The buyer never types a transaction id.
  function waiting(order) {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;font-size:34px;margin:8px 0 2px', '⏳'));
    s.appendChild(el('div', 'text-align:center;font-weight:900;font-size:16px;color:#c6f55e', 'بانتظار تأكيد الدفع'));
    s.appendChild(el('div', 'text-align:center;color:#9aa6bf;font-size:12.5px;margin:6px 0 2px',
      'تأكيد الدفع يدوي من إدارة المتجر. لا تحتاج إرسال أي رقم — بعد التأكيد يظهر زر التحميل هنا، وتجده أيضاً في «طلباتي».'));
    var zone = el('div', 'margin-top:14px');
    s.appendChild(zone);
    var b = el('button', 'width:100%;margin-top:10px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'إغلاق');
    b.onclick = close;
    s.appendChild(b);
    watch(order, zone);
  }

  function done(order, tx) {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;font-size:38px;margin:6px 0', '✓'));
    s.appendChild(el('div', 'text-align:center;font-weight:900;font-size:17px;color:#c6f55e', 'وصلنا إثبات التحويل'));
    s.appendChild(el('div', 'text-align:center;color:#9aa6bf;font-size:12.5px;margin-top:6px',
      'طلبك رقم ' + order.id + ' الآن قيد المراجعة. القالب يُفتح للتحميل فور تأكيد الدفع، وتقدر تحمّله مرتين فقط.'));
    var zone = el('div', 'margin-top:14px');
    s.appendChild(zone);
    var b = el('button', 'width:100%;margin-top:10px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'إغلاق');
    b.onclick = close;
    s.appendChild(b);
    watch(order, zone);
  }

  // Poll the order until it is paid, then hand over the file itself (twice at most).
  function watch(order, zone) {
    var token = order.downloadToken || '';
    if (!token) return;
    var base = (order.slug || 'qawalibak').replace(/[^a-z0-9-]/gi, '');
    var nameSite = base + '-website.html';
    var nameInfo = base + '-info.zip';
    var tries = 0;
    function success(msg) {
      var d = document.getElementById('qaw-success');
      if (!d) {
        d = document.createElement('div');
        d.id = 'qaw-success';
        d.style.cssText = 'margin-top:10px;padding:12px;border-radius:12px;background:#12240b;color:#c6f55e;' +
          'font-weight:900;font-size:13.5px;text-align:center';
        zone.appendChild(d);
      }
      d.textContent = msg;
    }
    function paint(st) {
      zone.innerHTML = '';
      if (!st) return;
      if (st.paid && st.downloadsLeft > 0) {
        var go = el('button', 'width:100%;padding:14px;border:none;border-radius:12px;' +
          'background:#c6f55e;color:#0d1a06;font-weight:900;font-size:15px;cursor:pointer',
          (IN_APP ? 'نزّل الموقع (متبقي ' : 'افتح الموقع الآن (متبقي ') + st.downloadsLeft + ')');
        go.onclick = function () {
          // If the buyer edited this template with the AI editor, hand over the edited pack.
          if (window.__qawEditedPack && window.__qawEditedPack(order.slug || base, st.infoUrl, st.downloadUrl, nameSite,
              function () { success('نزلت النسخة المعدّلة ومعها كل الملفات'); })) return;
          // In the app the file is saved; in a browser the template opens as a real
          // page straight away, exactly like the free templates do.
          if (IN_APP) { deliver(st.downloadUrl, nameSite); success('نزلت الملفات — القالب كامل في مجلد التنزيلات'); return; }
          try { var w = window.open(st.downloadUrl + '&open=1', '_blank'); if (!w) window.location.href = st.downloadUrl; }
          catch (e) { window.location.href = st.downloadUrl; }
          success('نزلت الملفات — القالب كامل في مجلد التنزيلات');
        };
        zone.appendChild(go);
        if (st.infoUrl) {
          var inf = el('button', 'width:100%;margin-top:8px;padding:12px;border:1px solid #2b3a51;border-radius:12px;' +
            'background:#1b2534;color:#f4f7fb;font-weight:800;font-size:13.5px;cursor:pointer',
            'نزّل الحزمة: الموقع + التعليمات (ZIP)');
          inf.onclick = function () { deliver(st.infoUrl, nameInfo); };
          zone.appendChild(inf);
        }
        zone.appendChild(el('div', 'text-align:center;color:#9aa6bf;font-size:11.5px;margin-top:6px',
          'لكل ملف تحميلان — الموقع يفتح مباشرة كأي موقع، والحزمة ZIP فيها الموقع والتعليمات.'));
      } else if (st.paid) {
        zone.appendChild(el('div', 'text-align:center;color:#ffb86b;font-size:12.5px',
          'استُخدمت مرات التحميل المسموحة لهذا الشراء (2).'));
      } else {
        zone.appendChild(el('div', 'text-align:center;color:#9aa6bf;font-size:12.5px',
          'بانتظار تأكيد الدفع… سيظهر زر التحميل هنا بعد التأكيد.'));
      }
    }
    function tick() {
      tries++;
      fetch(API + '/status?t=' + encodeURIComponent(token))
        .then(function (r) { return r.json(); })
        .then(function (st) {
          paint(st);
          if (st && st.paid && st.downloadsLeft > 0 && !zone.getAttribute('data-autodl')) {
            zone.setAttribute('data-autodl', '1');
            try {
              if (window.__qawEditedPack && window.__qawEditedPack(order.slug || base, st.infoUrl, st.downloadUrl, nameSite,
                  function () { success('نزلت النسخة المعدّلة ومعها كل الملفات'); })) return;
              deliver(st.downloadUrl, nameSite);
              success('نزلت الملفات — القالب كامل في مجلد التنزيلات');
            } catch (e) {}
          }
          if (!(st && st.paid) && tries < 200) setTimeout(tick, 4000);
        })
        .catch(function () { if (tries < 200) setTimeout(tick, 6000); });
    }
    tick();
  }

  function freeNotice() {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;padding:14px 4px 6px;color:#c6f55e;font-weight:800;font-size:16px', 'هذا القالب مجاني'));
    s.appendChild(el('div', 'text-align:center;padding:0 4px 10px;color:#9aa6bf;font-size:13px',
      'حمّله مباشرة من زر «تحميل» على البطاقة — بلا حساب دفع وبلا أي مبلغ.'));
    var b = el('button', 'width:100%;margin-top:8px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'تمام');
    b.onclick = close;
    s.appendChild(b);
  }

  function notReady(price) {
    var s = sheetHTML();
    s.appendChild(el('div', 'text-align:center;padding:18px 4px;color:#9aa6bf;font-size:13px',
      'الدفع بـ USDT قيد التفعيل. سعر هذا القالب ' + (price || cfg.priceUsd) + ' USDT، وسيظهر العنوان والمبلغ ورمز QR بمجرد فتح الدفع.'));
    var b = el('button', 'width:100%;margin-top:8px;padding:13px;border:1px solid #2b3a51;border-radius:12px;' +
      'background:#1b2534;color:#f4f7fb;font-weight:700;cursor:pointer', 'تمام');
    b.onclick = close;
    s.appendChild(b);
  }

  // ---------------- buttons on cards ----------------
  // A free template gives two files from one press: the site file opens in the
  // browser (it is a real page, no unzip) and the zip lands in the downloads.
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[download]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (!/-website\.zip($|[?#])/i.test(href)) return;
    var slug = (href.match(/([^\/]+?)-website\.zip/i) || [])[1] || '';
    if (!slug || (window.__qawFree || []).indexOf(slug) === -1) return;
    ev.preventDefault();
    var zipUrl = absolute(href);
    var siteUrl = absolute(slug + '-website.html');
    if (IN_APP) deliver(zipUrl, slug + '-website.zip', siteUrl);
    else { try { window.open(siteUrl, '_blank', 'noopener'); } catch (e) {} window.location.href = zipUrl; }
  }, true);

  function addButtons() {
    if (!priced) return;
    var cards = document.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var actions = card.querySelector('.actions');
      if (!actions) continue;
      var slugNow = card.getAttribute('data-slug') || cardSlug(card);
      if (slugNow && card.getAttribute('data-slug') !== slugNow) card.setAttribute('data-slug', slugNow);
      var price = priceOf(card);
      var dl = actions.querySelector('a.download');
      var btn = actions.querySelector('.pay-usdt');

      if (price === 0) {
        // Free template: the card's own download link stays open, nothing to pay.
        if (btn && btn !== dl) btn.remove();
        injectFreeStyle();
        if (!card.classList.contains('is-free')) card.classList.add('is-free');
        var flag = card.querySelector('.free-flag');
        if (!flag) {
          flag = el('span', '', 'مجاني');
          flag.className = 'free-flag';
          var shot = card.querySelector('.shot');
          (shot || card.querySelector('.card-meta') || card).appendChild(flag);
        }
        if (dl) {
          if (dl.hasAttribute('data-price')) dl.removeAttribute('data-price');
          dl.classList.add('is-free-btn');
          dl.removeAttribute('style');
          if (dl.textContent.trim() !== 'تحميل ↓') dl.textContent = 'تحميل ↓';
          if (dl.getAttribute('aria-label') !== 'تحميل القالب المجاني') dl.setAttribute('aria-label', 'تحميل القالب المجاني');
          if (dl.onclick) dl.onclick = null;
        }
        continue;
      }

      // Paid template: one button only, and it is the download button — pressing it
      // starts the payment. The open zip link is removed so nobody downloads free.
      if (dl) {
        if (!btn) {
          dl.classList.add('pay-usdt');
          dl.removeAttribute('download');
          dl.setAttribute('href', '#');
          btn = dl;
        } else if (btn !== dl) {
          dl.parentNode.removeChild(dl);
        }
      }
      if (!btn) {
        btn = el('button', '');
        btn.type = 'button';
        btn.className = 'secondary pay-usdt';
        actions.appendChild(btn);
      }
      // Write only when something actually changes: every write here fires the
      // page's mutation observer, and rewriting identical text on each pass made
      // the catalogue loop on itself (the slowdown the owner saw).
      var label = cfg.ready ? ('تحميل — ' + price + '$') : (price + '$ · قريباً');
      if (btn.getAttribute('data-price') !== String(price)) btn.setAttribute('data-price', String(price));
      if (btn.textContent !== label) btn.textContent = label;
      if (btn.getAttribute('data-styled') !== '1') {
        btn.style.cssText = 'cursor:pointer;font-weight:700;' + (cfg.ready ? '' : 'opacity:.55;');
        btn.setAttribute('data-styled', '1');
      }
      btn.onclick = function (ev) {
        ev.preventDefault();
        if (!cfg.ready) { notReady(Number(ev.currentTarget.getAttribute('data-price')) || cfg.priceUsd); return; }
        step1(ev.currentTarget.closest('.card'), Number(ev.currentTarget.getAttribute('data-price')) || cfg.priceUsd);
      };
    }
  }

  function refreshLabels() {
    var cards = document.querySelectorAll('.card');
    for (var i = 0; i < cards.length; i++) {
      var btn = cards[i].querySelector('.pay-usdt');
      if (!btn) continue;
      var price = priceOf(cards[i]);
      btn.setAttribute('data-price', String(price));
      btn.textContent = price === 0 ? 'تحميل ↓' : (cfg.ready ? ('تحميل — ' + price + '$') : (price + '$ · قريباً'));
      btn.style.opacity = (price === 0 || cfg.ready) ? '1' : '.55';
      btn.style.color = price === 0 ? '#c6f55e' : '';
    }
  }

  function boot() {
    addButtons();
    new MutationObserver(function () { addButtons(); })
      .observe(document.documentElement, { subtree: true, childList: true });
    Promise.all([
      fetch(API + '/pay').then(function (r) { return r.json(); }).catch(function () { return {}; }),
      fetch(API + '/prices').then(function (r) { return r.json(); }).catch(function () { return {}; })
    ]).then(function (res) {
      var j = res[0] || {}, k = res[1] || {};
      cfg = { ready: !!j.ready, network: j.network || cfg.network, priceUsd: Number(j.priceUsd) || cfg.priceUsd, bcp: !!j.bcp };
      priceMap = { free: Array.isArray(k.free) ? k.free : [], prices: k.prices || {} };
      window.__qawFree = priceMap.free;
      priced = true;
      addButtons();
      refreshLabels();
    }).catch(function () {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
