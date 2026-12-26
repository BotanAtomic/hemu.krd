// The button of a listing page (functions/listing-page.mjs) on Android. Its intent URL opens the listing in hemû, or
// Google Play when the app is missing. As in /store-redirect.js: an app's own web view ("; wv)" in the user agent)
// usually turns an intent URL into an error page, so there the button is a plain Google Play link; and a browser that
// ignores intent URLs stays on the page, so a timer goes to Google Play unless the page was hidden or left first.
(function () {
  var bar = document.querySelector('[data-play]');
  if (!bar || document.documentElement.getAttribute('data-os') !== 'android') return;
  var play = bar.getAttribute('data-play');
  var button = bar.querySelector('a');
  if (/; wv\)/.test(navigator.userAgent)) {
    button.href = play;
    return;
  }
  var timer;
  var stop = function () {
    clearTimeout(timer);
  };
  button.addEventListener('click', function () {
    stop();
    timer = setTimeout(function () {
      if (document.visibilityState !== 'hidden') location.href = play;
    }, 2500);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') stop();
  });
  addEventListener('pagehide', stop);
})();

// Count catalog clicks and subsequent app/store button taps separately.
// Never send a listing id, cursor, referrer, cookie or search term. The link
// itself works even when the request is blocked or the browser leaves early.
(function () {
  if (location.hostname !== 'hemu.krd' || typeof fetch !== 'function') return;
  var detail = location.pathname.startsWith('/listing/');
  var source = detail ? document.referrer : location.href;
  if (!source) return;
  var page = new URL(source);
  if (page.origin !== location.origin) return;
  var category = page.pathname.match(/^\/(ckb|ku|en|ar|tr|fa)\/(?:erbil\/((?:cars(?:\/(?:toyota(?:\/(?:corolla|land-cruiser))?|hyundai(?:\/tucson)?|kia|nissan|ford|chevrolet|bmw|mercedes-benz))?|phones(?:\/(?:apple(?:\/iphone-15)?|samsung))?|houses|apartments-for-rent))|((?:duhok\/cars|sulaymaniyah\/(?:cars(?:\/toyota)?|houses|phones(?:\/apple)?))))$/);
  if (!category) return;
  var section = category[2] || category[3];
  document.addEventListener('click', function (event) {
    var link = event.target.closest(detail ? 'footer a' : '.grid a');
    if (!link || event.defaultPrevented || !event.isTrusted) return;
    var action = detail ? (link.protocol === 'intent:' ? 'intent' : 'store') : 'listing';
    fetch('/catalog-click/' + action + '/' + category[1] + '/' + section, {
      method: 'HEAD', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', keepalive: true
    }).catch(function () {});
  });
})();
