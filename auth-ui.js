/* Qawalibak auth layer — the SAME file runs on the website and inside the Android app,
   so both stay identical: sign-in gate, small in-page account mark with a compact
   account panel (name + email + sign out), and no text selection on UI chrome. */
(function () {
  var KEY = 'qaw_session';
  var isLoginPage = /login\.html$/.test(location.pathname);
  var session = null;
  try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }

  if (isLoginPage) return;
  if (!(session && session.token)) { location.replace('login.html'); return; }

  var css = document.createElement('style');
  css.textContent = '*{-webkit-user-select:none;-moz-user-select:none;-ms-user-select:none;user-select:none;' +
    '-webkit-touch-callout:none}' +
    'input,textarea,[contenteditable="true"]{-webkit-user-select:text;user-select:text}';
  (document.head || document.documentElement).appendChild(css);
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('selectstart', function (e) {
    var t = e.target;
    if (t && /^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
    e.preventDefault();
  });

  function signOut() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.replace('login.html');
  }

  function attach() {
    if (document.getElementById('qaw-account')) return;
    var row = document.createElement('div');
    row.id = 'qaw-account-row';
    row.style.cssText = 'display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:6px 15px 0;';

    var chip = document.createElement('div');
    chip.id = 'qaw-account';
    chip.style.cssText = 'position:static;display:inline-flex;align-items:center;gap:7px;' +
      'background:rgba(24,30,44,.9);border:1px solid #303a4e;border-radius:999px;padding:5px 10px 5px 6px;' +
      'color:#f7f8ff;font:600 11px/1 system-ui,Arial,sans-serif;cursor:pointer;';
    var av = document.createElement('span');
    av.textContent = (session.name || '؟').trim().charAt(0);
    av.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#c6f55e;color:#17210a;display:flex;' +
      'align-items:center;justify-content:center;font-weight:800;font-size:11px;';
    var label = document.createElement('span');
    label.textContent = session.name || '';
    chip.appendChild(av);
    chip.appendChild(label);
    chip.setAttribute('role', 'button');
    chip.setAttribute('aria-label', 'حسابك');

    var panel = document.createElement('div');
    panel.id = 'qaw-account-panel';
    panel.style.cssText = 'display:none;max-width:230px;padding:9px 11px;background:#181e2c;' +
      'border:1px solid #303a4e;border-radius:12px;color:#f7f8ff;' +
      'font:12px/1.55 system-ui,Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35);';
    var nm = document.createElement('div');
    nm.textContent = session.name || '';
    nm.style.cssText = 'font-weight:800;font-size:13px;';
    var em = document.createElement('div');
    em.textContent = session.email || '';
    em.style.cssText = 'color:#9aa6bf;direction:ltr;text-align:left;font-size:11px;word-break:break-all;margin-top:2px;';
    var out = document.createElement('button');
    out.type = 'button';
    out.textContent = 'خروج من الحساب';
    out.style.cssText = 'margin-top:8px;width:100%;padding:6px 8px;border-radius:8px;cursor:pointer;' +
      'border:1px solid #3a4560;background:#232b3d;color:#ff9d9d;' +
      'font:700 11px/1 system-ui,Arial,sans-serif;';
    out.onclick = signOut;
    panel.appendChild(nm);
    panel.appendChild(em);
    panel.appendChild(out);

    chip.onclick = function () {
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    };

    row.appendChild(chip);
    row.appendChild(panel);

    var header = document.querySelector('header') || document.querySelector('.wrap.nav') || document.querySelector('nav');
    if (!header || !header.parentElement) { document.body.insertBefore(row, document.body.firstChild); return; }
    header.parentElement.insertBefore(row, header.nextSibling);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach); else attach();
})();
