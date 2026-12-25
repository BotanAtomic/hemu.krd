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
