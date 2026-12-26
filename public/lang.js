// Chooses the landing page language before first paint. Classic, render-blocking
// script (the CSP forbids inline scripts) so <html lang dir> is right when the
// static Sorani markup in index.html is first drawn. This is the only language
// detector: src/translations.ts reads the result from <html data-lang>.
(function () {
  var rtl = { ckb: 1, ar: 1, fa: 1 };
  var known = { ckb: 1, ku: 1, en: 1, ar: 1, tr: 1, fa: 1 };
  var byLocale = { ckb: 'ckb', ku: 'ku', en: 'en', ar: 'ckb', tr: 'tr', fa: 'fa' };
  var root = document.documentElement;
  // A shared language URL wins without overwriting the visitor's preference.
  var fixed = root.dataset && root.dataset.home;
  var lang = fixed || 'ckb';
  try {
    var saved = fixed || localStorage.getItem('hemu-lang');
    var zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (saved && known[saved] === 1) {
      lang = saved;
    } else if (zone === 'Asia/Baghdad' || zone === 'Asia/Tehran') {
      lang = 'ckb';
    } else {
      var locales = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
      for (var i = 0; i < locales.length; i++) {
        var base = String(locales[i]).toLowerCase().split('-')[0];
        if (Object.prototype.hasOwnProperty.call(byLocale, base)) {
          lang = byLocale[base];
          break;
        }
      }
    }
  } catch (e) {}
  root.lang = lang;
  root.dir = rtl[lang] ? 'rtl' : 'ltr';
  root.setAttribute('data-lang', lang);
  // The visitor's own store, chosen before first paint: an iPhone or an iPad sees only the App Store, an Android phone
  // only Google Play, anything else both.
  var ua = navigator.userAgent;
  var os = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(ua) ? 'android' : '';
  if (os) root.setAttribute('data-os', os);
  // index.html is drawn in Sorani; hide its text until src/main.ts has
  // translated it, so nobody sees the wrong language flash.
  if (!fixed && lang !== 'ckb') root.className += ' lang-pending';
  // the opening card (index.html .splash) shows only where scripts run; src/main.ts lifts it
  root.className += ' splashing';
})();
