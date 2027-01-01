/* ai-edit.js — التعديل بالذكاء الاصطناعي لصاحب القالب، نسخة تجريبية
   - يعمل على القوالب المدفوعة فقط (القوالب المجانية بلا تعديل حسب طلب صاحب المشروع)
   - كل تعديل في جلسة خاصة بصاحب الحساب، وتنتهي عند التحميل أو بعد ٢٤ ساعة
   - لا يُلمس أي ملف قالب على الخادم: الأصل يبقى كما هو لكل المستخدمين */
(function () {
  var API = 'https://kro-ai.lm8091930.workers.dev';
  var TTL = 24 * 60 * 60 * 1000;


  /* ---------- أنماط الورقة (تُحقن من هنا حتى لا نلمس ملفات التنسيق) ---------- */
  function injectCss() {
    if (document.getElementById('ai-css')) return;
    var st = document.createElement('style'); st.id = 'ai-css';
    st.textContent = [
      '#ai-sheet{position:fixed;inset:0;z-index:9999;background:#0b111b;display:flex;flex-direction:column}',
      '.ai-top{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px;border-bottom:1px solid #1a2434;background:#0d1520}',
      '.ai-title{font-weight:800;font-size:14.5px;color:#eef3fb;line-height:1.5}',
      '.ai-x{background:#1b2534;color:#cfd8e6;border:0;border-radius:10px;width:34px;height:34px;font-size:16px}',
      '.ai-pvbtn{flex:0 0 auto;margin:10px 14px 0;background:#c6f55e;color:#0d1a06;border:0;border-radius:12px;padding:12px;font-weight:900;font-size:14px}',
      '.ai-body{flex:1 1 auto;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px}',
      '.ai-msg{font-size:13.5px;line-height:1.7;padding:9px 12px;border-radius:12px;max-width:88%;white-space:pre-wrap}',
      '.ai-msg.me{align-self:flex-end;background:#1c2b1a;color:#d9f7c4}',
      '.ai-msg.ai{align-self:flex-start;background:#141d2a;color:#d5dfec}',
      '.ai-dl{display:block;width:100%;margin-top:8px;background:#c6f55e;color:#0d1a06;border:0;border-radius:12px;padding:13px;font-weight:900;font-size:14px}',
      '.ai-chips{flex:0 0 auto;display:flex;gap:6px;overflow-x:auto;padding:0 14px 8px}',
      '.ai-chip{white-space:nowrap;background:#16202e;color:#cfd8e6;border:1px solid #22304a;border-radius:999px;padding:8px 12px;font-size:12.5px}',
      '.ai-bar{flex:0 0 auto;display:flex;gap:8px;padding:0 14px 16px}',
      '.ai-input{flex:1;background:#111a26;border:1px solid #22304a;border-radius:14px;color:#eef3fb;padding:14px;font-size:14.5px}',
      '.ai-send{background:#c6f55e;color:#0d1a06;font-weight:900;border:0;border-radius:14px;padding:0 18px;font-size:15px}',
      '.ai-note{flex:0 0 auto;font-size:11px;color:#7f8ea6;line-height:1.6;text-align:center;padding:0 14px 12px}',
      '#ai-pv{position:fixed;inset:0;z-index:10000;background:#05080d;display:flex;flex-direction:column}',
      '.ai-pvtop{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #1a2434;color:#eef3fb;font-weight:800}',
      '.ai-pvbody{flex:1 1 auto;overflow:auto;padding:14px}',
      '.ai-pv-card{background:#0b111b;border:1px solid #1e2a3b;border-radius:14px;padding:14px}',
      '.ai-pv-brand{font-weight:900;font-size:16px;color:#c6f55e;margin-bottom:6px}',
      '.ai-pv-eyebrow{font-size:11px;color:#8fa0b8;letter-spacing:.4px}',
      '.ai-pv-title{font-weight:800;font-size:18px;margin:4px 0}',
      '.ai-pv-desc{font-size:13px;color:#b9c6d8;line-height:1.7}',
      '.ai-pv-cta{display:inline-block;margin-top:9px;background:#c6f55e;color:#0d1a06;font-weight:800;font-size:12px;padding:7px 13px;border-radius:9px}',
      '.ai-pv-items{margin-top:11px;display:grid;gap:6px}',
      '.ai-pv-item{display:flex;justify-content:space-between;gap:8px;background:#111a26;border-radius:9px;padding:8px 11px;font-size:13px}',
      '.ai-pv-iname{color:#e8eef8}.ai-pv-iprice{color:#c6f55e;font-weight:700;white-space:nowrap}',
      '.ai-pv-contact{margin-top:10px;font-size:12px;color:#8fa0b8}',
      'button.ai-edit-btn{background:#c6f55e !important;color:#0d1a06 !important;font-weight:900 !important;border:0 !important;margin-top:6px;width:100%}'
    ].join('');
    document.head.appendChild(st);
  }

  function $(s, r) { return (r || document).querySelector(s); }
  function humanErr(e, fallback) {
    var m = (e && e.message) ? String(e.message) : '';
    if (!/[\u0600-\u06FF]/.test(m)) m = fallback || 'خطأ غير متوقع، جرّب مرة أخرى';
    return m;
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function email() {
    try { var s = JSON.parse(localStorage.getItem('qaw_session') || '{}'); return (s.email || s.name || 'anon').toLowerCase(); }
    catch (e) { return 'anon'; }
  }
  function slugOf(card) {
    var s = card.getAttribute('data-slug'); if (s) return s; // pay.js يحفظه قبل تحويل الرابط إلى #
    var a = card.querySelector('a.download'); if (!a) return '';
    var h = a.getAttribute('href') || '';
    var m = h.match(/([^\/]+?)-website\.zip/i);
    return m ? m[1] : '';
  }
  function isFree(slug) { return (window.__qawFree || []).indexOf(slug) !== -1; }
  function storeKey(slug) { return 'qaw_edit_v1:' + email() + ':' + slug; }

  /* ---------- بيانات البداية: نفس مخطط كل القوالب ---------- */
  function starter(slug, title) {
    return {
      currency: 'ر.س',
      brand: { name: title || 'متجرك' },
      hero: { eyebrow: 'مرحباً بك', head: 'اكتب هنا عنوان موقعك.', desc: 'وصف قصير لما تقدّمه.', cta: 'تصفّح' },
      section: { title: 'المنتجات', note: '' },
      action: 'أضف للسلة',
      sendLabel: 'أرسل الطلب على واتساب',
      orderIntro: 'أرغب بطلب ما يلي:',
      items: [
        { id: 'i1', name: 'المنتج الأول', type: 'عام', desc: 'وصف المنتج الأول.', price: '100' },
        { id: 'i2', name: 'المنتج الثاني', type: 'عام', desc: 'وصف المنتج الثاني.', price: '150' },
        { id: 'i3', name: 'المنتج الثالث', type: 'عام', desc: 'وصف المنتج الثالث.', price: '200' }
      ],
      about: { title: 'من نحن', body: ['سطر عن نشاطك.'] },
      contact: { whatsapp: '', email: '', phone: '', facebook: '', instagram: '', x: '', map: '' }
    };
  }

  /* ---------- الجلسة ---------- */
  function loadSession(slug, title) {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(storeKey(slug)) || 'null'); } catch (e) { raw = null; }
    if (raw && raw.ts && (Date.now() - raw.ts) < TTL && raw.data) return raw;
    return { ts: Date.now(), data: starter(slug, title), history: [] };
  }
  function saveSession(slug, s) { try { localStorage.setItem(storeKey(slug), JSON.stringify(s)); } catch (e) {} }
  function clearSession(slug) { try { localStorage.removeItem(storeKey(slug)); } catch (e) {} }

  /* ---------- التحقق من رقعة التعديل ---------- */
  var STR = { 'brand.name': 60, 'hero.eyebrow': 40, 'hero.head': 70, 'hero.desc': 220, 'hero.cta': 24,
    'section.title': 40, 'section.note': 120, action: 24, sendLabel: 40, orderIntro: 60,
    'about.title': 40, 'contact.whatsapp': 40, 'contact.email': 80, 'contact.phone': 30,
    'contact.facebook': 120, 'contact.instagram': 120, 'contact.x': 120, 'contact.map': 160, currency: 8 };
  function allowedPath(p, data) {
    if (STR[p] !== undefined) return STR[p];
    var m = p.match(/^items\.(\d+)\.(name|type|desc|price)$/);
    if (m && data.items && data.items[Number(m[1])]) return m[2] === 'desc' ? 200 : (m[2] === 'price' ? 12 : 40);
    return 0;
  }
  function clean(v) {
    if (typeof v !== 'string') return null;
    if (/<\s*script|javascript:|on\w+\s*=/i.test(v)) return null;
    return v.trim();
  }
  /* أسماء الحقول بلغة الزبون، لا بمفاتيح الكود */
  var ORD = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
  var FIELD_AR = {
    'brand.name': 'اسم المتجر',
    'hero.eyebrow': 'السطر الصغير فوق العنوان',
    'hero.head': 'العنوان الرئيسي',
    'hero.desc': 'الوصف التعريفي',
    'hero.cta': 'نص الزر الرئيسي',
    'section.title': 'عنوان قسم المنتجات',
    'section.note': 'ملاحظة القسم',
    'action': 'نص زر الإضافة',
    'sendLabel': 'نص زر الإرسال',
    'orderIntro': 'مقدمة رسالة الطلب',
    'about.title': 'عنوان «من نحن»',
    'currency': 'رمز العملة',
    'contact.whatsapp': 'رقم الواتساب',
    'contact.email': 'البريد الإلكتروني',
    'contact.phone': 'رقم الهاتف',
    'contact.facebook': 'رابط فيسبوك',
    'contact.instagram': 'رابط إنستغرام',
    'contact.x': 'رابط إكس',
    'contact.map': 'رابط الموقع على الخريطة'
  };
  function humanField(p) {
    if (FIELD_AR[p]) return FIELD_AR[p];
    var m = p.match(/^items\.(\d+)\.(name|price|desc|type)$/);
    if (m) {
      var i = Number(m[1]);
      var which = ORD[i] ? ('المنتج ' + ORD[i]) : ('المنتج رقم ' + (i + 1));
      var what = { name: 'اسم', price: 'سعر', desc: 'وصف', type: 'تصنيف' }[m[2]];
      return what + ' ' + which;
    }
    return p;
  }

  // بعض النماذج ترجع كائناً متداخلاً بدل مفاتيح منقّطة: نُسطّحه قبل التحقق.
  function flatten(obj, prefix, out, depth) {
    out = out || {};
    if (depth > 4) return out;
    Object.keys(obj || {}).forEach(function (k) {
      var v = obj[k], path = prefix ? prefix + '.' + k : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, path, out, (depth || 0) + 1);
      else if (Array.isArray(v)) {
        v.forEach(function (item, i) {
          if (item && typeof item === 'object') flatten(item, path + '.' + i, out, (depth || 0) + 1);
          else out[path + '.' + i] = item;
        });
      } else out[path] = v;
    });
    return out;
  }

  function applyPatch(data, patch) {
    patch = flatten(patch, '', {}, 0);
    var keys = Object.keys(patch || {});
    if (!keys.length) return { ok: false, error: 'ما وصلني تعديل مفهوم. جرّب صيغة أوضح.' };
    if (keys.length > 40) return { ok: false, error: 'التعديل كبير مرة واحدة. اطلب أقل.' };
    var next = JSON.parse(JSON.stringify(data));
    var applied = [];
    var skipped = 0;
    for (var i = 0; i < keys.length; i++) {
      var p = String(keys[i]).replace(/^(البيانات|القالب|data|template)\./i, '').trim();
      if (!p) continue;
      var cap = allowedPath(p, next);
      if (!cap) { skipped++; continue; }               // خارج النطاق: نتجاهله ونكمل الباقي
      var v = clean(patch[p]);
      if (v === null) { skipped++; continue; }
      if (v.length > cap) v = v.slice(0, cap);
      var parts = p.split('.');
      var o = next;
      for (var k = 0; k < parts.length - 1; k++) o = o[parts[k]];
      o[parts[parts.length - 1]] = v;
      applied.push(p);
    }
    if (!applied.length) {
      return { ok: false, error: 'هذا الطلب خارج ما أقدر أعدّله. أقدر أغيّر النصوص والأسعار وبيانات التواصل داخل القالب؛ أما التصميم والألوان وإضافة صفحات فتحتاج تعديلاً يدوياً على الكمبيوتر.' };
    }
    return { ok: true, data: next, applied: applied, skipped: skipped };
  }

  /* ---------- النداء للنموذج ---------- */
  function askModel(data, instruction) {
    var sys = 'أنت محرر بيانات قالب موقع عربي. تصلك بيانات القالب JSON وأمر صاحب الموقع. ' +
      'أعد فقط الحقول التي تتغيّر، ككائن JSON مسطح بمفاتيح منقّطة مثل hero.head أو items.1.price أو contact.whatsapp، بلا أي بادئة قبل المفتاح. ' +
      'لا تغيّر أي حقل لم يُطلب، ولا تكتب أي شرح أو نص خارج JSON. حافظ على أسلوب النص العربي.';
    var usr = JSON.stringify({ 'البيانات': data, 'الأمر': instruction });
    return fetch(API + '/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }], stream: false })
    }).then(function (r) { return r.json(); }).then(function (d) {
      var t = d && d.choices && d.choices[0] && d.choices[0].message ? d.choices[0].message.content : '';
      t = String(t || '').replace(/```json|```/g, '').trim();
      var a = t.indexOf('{'), b = t.lastIndexOf('}');
      if (a < 0 || b < 0) throw new Error('رد غير مفهوم من النموذج');
      return JSON.parse(t.slice(a, b + 1));
    });
  }

  /* ---------- واجهة المعاينة ---------- */
  function money(data, v) { return (v == null ? '' : v) + ' ' + (data.currency || ''); }
  function renderPreview(box, data) {
    box.innerHTML = '';
    var head = el('div', 'ai-pv-head');
    head.appendChild(el('div', 'ai-pv-brand', data.brand.name || ''));
    var h = el('div', 'ai-pv-hero');
    h.appendChild(el('div', 'ai-pv-eyebrow', data.hero.eyebrow || ''));
    h.appendChild(el('div', 'ai-pv-title', data.hero.head || ''));
    h.appendChild(el('div', 'ai-pv-desc', data.hero.desc || ''));
    var cta = el('div', 'ai-pv-cta', data.hero.cta || '');
    h.appendChild(cta);
    head.appendChild(h);
    box.appendChild(head);
    var list = el('div', 'ai-pv-items');
    (data.items || []).forEach(function (it) {
      var row = el('div', 'ai-pv-item');
      row.appendChild(el('div', 'ai-pv-iname', it.name || ''));
      row.appendChild(el('div', 'ai-pv-iprice', money(data, it.price)));
      list.appendChild(row);
    });
    box.appendChild(list);
    var c = data.contact || {};
    var line = [c.whatsapp ? ('واتساب ' + c.whatsapp) : '', c.phone ? ('هاتف ' + c.phone) : '', c.email || ''].filter(Boolean).join(' · ');
    if (line) box.appendChild(el('div', 'ai-pv-contact', line));
  }

  /* ---------- الورقة ---------- */
  function openSheet(card, slug) {
    var title = (card.querySelector('h3') || {}).textContent || slug;
    var session = loadSession(slug, title);
    var old = $('#ai-sheet'); if (old) old.remove();
    var oldPv = $('#ai-pv'); if (oldPv) oldPv.remove();

    var wrap = el('div', ''); wrap.id = 'ai-sheet';
    var top = el('div', 'ai-top');
    top.appendChild(el('div', 'ai-title', 'عدّل «' + title + '» بالذكاء الاصطناعي'));
    var x = el('button', 'ai-x', '✕'); x.type = 'button';
    x.onclick = function () { wrap.remove(); };
    top.appendChild(x);

    var pvbtn = el('button', 'ai-pvbtn', 'معاينة القالب'); pvbtn.type = 'button';

    var body = el('div', 'ai-body');
    var chips = el('div', 'ai-chips');
    ['غيّر اسم المتجر', 'غيّر الأسعار', 'غيّر رقم الواتساب', 'أعد كتابة العنوان الرئيسي'].forEach(function (t) {
      var b = el('button', 'ai-chip', t); b.type = 'button';
      b.onclick = function () { input.value = t + ': '; input.focus(); };
      chips.appendChild(b);
    });
    var bar = el('div', 'ai-bar');
    var input = el('input', 'ai-input'); input.type = 'text';
    input.placeholder = 'اكتب طلبك… مثال: اسم المتجر «استوديو النور» وسعر المنتج الأول 250';
    var send = el('button', 'ai-send', 'عدّل'); send.type = 'button';
    bar.appendChild(input); bar.appendChild(send);
    var note = el('div', 'ai-note', 'تعديلك محفوظ لك وحدك، وينتهي بعد التحميل أو بعد ٢٤ ساعة. القالب الأصلي لا يتغيّر لأي أحد.');

    wrap.appendChild(top); wrap.appendChild(pvbtn); wrap.appendChild(body); wrap.appendChild(chips); wrap.appendChild(bar); wrap.appendChild(note);
    document.body.appendChild(wrap);

    function say(who, text) {
      var m = el('div', 'ai-msg ' + (who === 'me' ? 'me' : 'ai'), text);
      body.appendChild(m); body.scrollTop = body.scrollHeight;
      return m;
    }

    // معاينة كاملة للقالب كما هو الآن بكل تعديل
    pvbtn.onclick = function () {
      var pv = el('div', ''); pv.id = 'ai-pv';
      var pt = el('div', 'ai-pvtop');
      pt.appendChild(el('div', '', 'معاينة «' + title + '»'));
      var px = el('button', 'ai-x', '✕'); px.type = 'button';
      px.onclick = function () { pv.remove(); };
      pt.appendChild(px);
      var pb = el('div', 'ai-pvbody');
      var pc = el('div', 'ai-pv-card');
      renderPreview(pc, session.data);
      pb.appendChild(pc);
      pv.appendChild(pt); pv.appendChild(pb); document.body.appendChild(pv);
    };

    // زر التحميل يظهر في المحادثة بعد أول تعديل، ويشرح الدفع
    function showDownload() {
      if (body.querySelector('.ai-dl')) return;
      say('ai', 'تعديلك جاهز. تحميل الملفات المعدّلة يكون بعد الدفع — اضغط الزر:');
      var d = el('button', 'ai-dl', 'حمّل الملفات المعدّلة'); d.type = 'button';
      d.onclick = function () {
        saveSession(slug, session);
        var a = card.querySelector('a.download');
        if (a) a.click();   // مسار الدفع الحالي؛ وبعد الدفع يأخذ الملفات المعدّلة
        say('ai', 'بعد إتمام الدفع تُسلَّم الملفات كما عدّلتها، وتنتهي الجلسة.');
      };
      var holder = el('div', 'ai-msg ai');
      holder.appendChild(d);
      body.appendChild(holder); body.scrollTop = body.scrollHeight;
    }

    function finish(res) {
      session.history.push(session.data);
      if (session.history.length > 10) session.history.shift();
      session.data = res.data; session.ts = Date.now();
      saveSession(slug, session); bumpToday();
      say('ai', 'تم. عدّلت: ' + res.applied.map(humanField).join('، ') +
        (res.skipped ? ' — وتخطّيت ' + res.skipped + ' حقل خارج نطاق التعديل (التصميم أو الألوان مثلاً).' : ''));
      showDownload();
    }

    function run() {
      var text = (input.value || '').trim();
      if (text.length < 3) { say('ai', 'اكتب طلبك أولاً.'); return; }
      if (usedToday() >= DAY_CAP) {
        say('ai', 'وصلت لحد التعديلات اليومي (' + DAY_CAP + ' تعديلاً). يتجدّد بعد منتصف الليل، وتقدر تحمّل اللي عدّلته الآن.');
        return;
      }
      input.value = ''; say('me', text);
      send.disabled = true;
      say('ai', 'أشتغل على الطلب…');
      askModel(session.data, text).then(function (patch) {
        var res = applyPatch(session.data, patch);
        if (!res.ok) {
          // محاولة ثانية بصيغة أصرح قبل أن نعتذر للزبون
          return askModel(session.data, text + '\n\nأعد فقط مفاتيح مثل brand.name أو hero.head أو items.0.price، بلا أي كلمة أخرى.').then(function (patch2) {
            var res2 = applyPatch(session.data, patch2);
            if (!res2.ok) { say('ai', res2.error); return; }
            finish(res2);
          });
        }
        finish(res);
      }).catch(function (e) {
        say('ai', 'ما قدرت أعدّل الآن (' + humanErr(e) + '). جرّب مرة أخرى.');
      }).then(function () { send.disabled = false; });
    }
    send.onclick = run;
    input.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); run(); } };

    say('ai', 'أهلاً. اكتب طلبك بالعربي وأنا أعدّل نصوص القالب وأسعاره وبيانات التواصل فيه. تقدر تعاين القالب في أي وقت من زر «معاينة القالب».');
    if (session.history.length) showDownload();
    return wrap;
  }

  /* ---------- تسليم الحزمة بعد الدفع مع التعديل ---------- */
  function replaceSiteData(src, data) {
    var i = src.indexOf('window.SITE_DATA');
    if (i < 0) return null;
    var a = src.indexOf('{', i);
    if (a < 0) return null;
    var depth = 0, inStr = false, esc = false, end = -1;
    for (var k = a; k < src.length; k++) {
      var ch = src[k];
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (ch === '\\') { esc = true; continue; }
        if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { end = k; break; } }
    }
    if (end < 0) return null;
    return src.slice(0, a) + JSON.stringify(data, null, 2) + src.slice(end + 1);
  }

  function saveBlob(blob, name, done) {
    // Inside the Android app a blob: link never reaches Android's downloader, so the
    // bytes go through the app's own bridge and are written to the phone's Downloads.
    if (window.QawNative && window.QawNative.saveBase64) {
      var fr = new FileReader();
      fr.onload = function () {
        var s = String(fr.result || '');
        var b64 = s.slice(s.indexOf(',') + 1);
        try { window.QawNative.saveBase64(name, b64); } catch (e) {}
        if (done) done();
      };
      fr.onerror = function () { if (done) done(); };
      fr.readAsDataURL(blob);
      return;
    }
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 4000);
    if (done) done();
  }

  window.__qawEditedPack = function (slug, infoUrl, siteUrl, siteName, after) {
    if (!slug || !window.fflate) return false;
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(storeKey(slug)) || 'null'); } catch (e) { raw = null; }
    if (!raw || !raw.history || !raw.history.length) return false;
    var data = raw.data;
    var url = infoUrl || siteUrl;
    if (!url) return false;
    fetch(url).then(function (r) {
      if (!r.ok) throw new Error('تعذّر جلب الملف (' + r.status + ')');
      return r.arrayBuffer();
    }).then(function (buf) {
      var zip = window.fflate.unzipSync(new Uint8Array(buf));
      var touched = 0;
      Object.keys(zip).forEach(function (name) {
        if (!/data\.js$/i.test(name)) return;
        var src = new TextDecoder('utf-8').decode(zip[name]);
        var out = replaceSiteData(src, data);
        if (out) { zip[name] = new TextEncoder().encode(out); touched++; }
      });
      if (!touched) throw new Error('ما وجدت ملف البيانات داخل الحزمة');
      var out2 = window.fflate.zipSync(zip, { level: 6 });
      var n = document.querySelector('#ai-sheet .ai-note');
      saveBlob(new Blob([out2], { type: 'application/zip' }), slug + '-website-edited.zip', function () {
        clearSession(slug);
        if (n) n.textContent = 'نزلت النسخة المعدّلة ومعها كل الملفات. القالب رجع لأصله.';
        if (typeof after === 'function') { try { after(); } catch (e) {} }
      });
    }).catch(function (e) {
      var n2 = document.querySelector('#ai-sheet .ai-note');
      if (n2) n2.textContent = 'تعذّر تجهيز النسخة المعدّلة: ' + humanErr(e);
    });
    return true;
  };

  /* ---------- سقف التعديلات اليومي لكل حساب ---------- */
  var DAY_CAP = 20;
  function dayKey() { return 'qaw_ai_count:' + email() + ':' + new Date().toISOString().slice(0, 10); }
  function usedToday() { try { return Number(localStorage.getItem(dayKey()) || 0); } catch (e) { return 0; } }
  function bumpToday() { try { localStorage.setItem(dayKey(), String(usedToday() + 1)); } catch (e) {} }

  /* ---------- التركيب على البطاقات ---------- */
  function install() {
    if (!window.__qawFree || !window.__qawFree.length) return; // لا نركّب شيئاً قبل معرفة المجاني من المدفوع
    var cards = document.querySelectorAll('article.card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var slug = slugOf(card);
      if (slug && isFree(slug)) { var b0 = card.querySelector('.ai-edit-btn'); if (b0) b0.remove(); continue; }
      if (!slug || isFree(slug)) continue;
      if (card.querySelector('.ai-edit-btn')) continue;
      var acts = card.querySelector('.actions');
      if (!acts) continue;
      var b = el('button', 'cta ai-edit-btn', 'عدّل بالذكاء الاصطناعي');
      b.type = 'button';
      b.onclick = function (s) { return function (ev) { ev.preventDefault(); ev.stopPropagation(); openSheet(this.card, s); }; }(slug);
      b.card = card;
      acts.appendChild(b);
    }
  }
  function boot() {
    injectCss();
    install();
    setInterval(install, 2500);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
