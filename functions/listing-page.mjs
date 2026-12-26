// The page behind a shared listing link, for a visitor who does not have hemû:
// the listing itself, and one button that leads to it in the app.
//
// One response serves every visitor (the CDN keeps a single copy), so each
// localized text is written once per language and the stylesheet shows the one
// /lang.js picked (<html data-lang>), or Soranî without scripts. The same goes
// for the buttons and <html data-os>. The seller's name and phone number are
// never part of the page.
import { cleanText, escapeHtml, formatPrice, LISTING_IMAGE_HOSTS, renderTags, SECURITY_HEADERS } from "./preview.mjs";

/** The site's headers, plus the hosts of the listing photos. firebase.json repeats them for /listing/** (a test keeps them equal). */
export const LISTING_HEADERS = Object.freeze({
  ...SECURITY_HEADERS,
  "Content-Security-Policy": SECURITY_HEADERS["Content-Security-Policy"].replace(
    "img-src 'self' data:",
    `img-src 'self' data: ${LISTING_IMAGE_HOSTS.map((host) => `https://${host}`).join(" ")}`,
  ),
  "X-Robots-Tag": "noindex",
});

/** The app's own wording (mobile locales/<language>/common.json), but for `installHint`, which only the site shows. */
export const WORDS = Object.freeze({
  ckb: {
    numberLocale: "ckb-IQ",
    rtl: true,
    contactSeller: "پەیوەندی بە فرۆشیارەوە بکە",
    installHint: "دوای دامەزراندنی ئەپی hemû، دووبارە کرتە لە هەمان بەستەر بکە بۆ کردنەوەی ئەم ڕیکلامە.",
    availableNow: "ئێستا بەردەستە",
    soldTitle: "ئەم ڕیکلامە فرۆشراوە",
    soldBody: "چیتر بەردەست نییە.",
    goneTitle: "ڕیکلامەکە بەردەست نییە",
    goneBody: "لەوانەیە فرۆشرابێت یان لابرابێت.",
    browse: "ڕیکلامەکان ببینە",
    free: "بەخۆڕایی",
    priceUnits: {
      hour: (p) => `${p} / کاتژمێر`,
      day: (p) => `${p} / ڕۆژ`,
      month: (p) => `${p} / مانگ`,
      year: (p) => `${p} / ساڵ`,
      project: (p) => `${p} / پڕۆژە`,
      from: (p) => `لە ${p} بەدواوە`,
    },
    conditions: {
      new: "نوێ",
      used: "بەکارهاتوو",
      like_new: "وەک نوێ",
      good: "باش",
      fair: "مامناوەند",
      for_parts: "بۆ پارچە / کار ناکات",
      new_with_tags: "نوێ بە تاگەوە",
      new_without_tags: "نوێ بێ تاگ",
    },
  },
  ku: {
    numberLocale: "ku",
    rtl: false,
    contactSeller: "Têkilî bi firoşkar re",
    installHint: "Piştî ku te hemû saz kir, dîsa li heman girêdanê bitikîne da ku ev reklam vebe.",
    availableNow: "Niha berdest e",
    soldTitle: "Ev reklam hatiye firotin",
    soldBody: "Êdî berdest nîne.",
    goneTitle: "Reklam êdî tune ye",
    goneBody: "Dibe ku hatibe firotin an rakirin.",
    browse: "Li reklaman bigere",
    free: "Belaş",
    priceUnits: {
      hour: (p) => `${p} / saet`,
      day: (p) => `${p} / roj`,
      month: (p) => `${p} / meh`,
      year: (p) => `${p} / sal`,
      project: (p) => `${p} / proje`,
      from: (p) => `Ji ${p}`,
    },
    conditions: {
      new: "Nû",
      used: "Bikaranînî",
      like_new: "Wek nû",
      good: "Baş",
      fair: "Navîn",
      for_parts: "Ji bo parçeyan / naxebite",
      new_with_tags: "Nû bi etîket",
      new_without_tags: "Nû bê etîket",
    },
  },
  en: {
    numberLocale: "en",
    rtl: false,
    contactSeller: "Contact seller",
    installHint: "Once hemû is installed, tap the same link again to open this listing.",
    availableNow: "Available now",
    soldTitle: "This listing is sold",
    soldBody: "It’s no longer available.",
    goneTitle: "Listing unavailable",
    goneBody: "It may have been sold or removed.",
    browse: "Browse listings",
    free: "Free",
    priceUnits: {
      hour: (p) => `${p} / hour`,
      day: (p) => `${p} / day`,
      month: (p) => `${p} / month`,
      year: (p) => `${p} / year`,
      project: (p) => `${p} / project`,
      from: (p) => `From ${p}`,
    },
    conditions: {
      new: "New",
      used: "Used",
      like_new: "Like new",
      good: "Good",
      fair: "Fair",
      for_parts: "For parts / not working",
      new_with_tags: "New with tags",
      new_without_tags: "New without tags",
    },
  },
  ar: {
    numberLocale: "ar-IQ",
    rtl: true,
    contactSeller: "التواصل مع البائع",
    installHint: "بعد تثبيت hemû، اضغط على الرابط نفسه مرة أخرى لفتح هذا الإعلان.",
    availableNow: "متوفر الآن",
    soldTitle: "هذا الإعلان مُباع",
    soldBody: "لم يعد متاحًا.",
    goneTitle: "الإعلان غير متاح",
    goneBody: "ربما تم بيعه أو إزالته.",
    browse: "تصفح الإعلانات",
    free: "مجاني",
    priceUnits: {
      hour: (p) => `${p} / ساعة`,
      day: (p) => `${p} / يوم`,
      month: (p) => `${p} / شهر`,
      year: (p) => `${p} / سنة`,
      project: (p) => `${p} / مشروع`,
      from: (p) => `ابتداءً من ${p}`,
    },
    conditions: {
      new: "جديد",
      used: "مستعمل",
      like_new: "كالجديد",
      good: "جيدة",
      fair: "مقبولة",
      for_parts: "لقطع الغيار / لا يعمل",
      new_with_tags: "جديد مع الملصق",
      new_without_tags: "جديد من دون ملصق",
    },
  },
  tr: {
    numberLocale: "tr-TR",
    rtl: false,
    contactSeller: "Satıcıya ulaş",
    installHint: "hemû’yu yükledikten sonra bu ilanı açmak için aynı bağlantıya tekrar dokun.",
    availableNow: "Şimdi yayında",
    soldTitle: "Bu ilan satıldı",
    soldBody: "Artık mevcut değil.",
    goneTitle: "İlan mevcut değil",
    goneBody: "Satılmış veya kaldırılmış olabilir.",
    browse: "İlanlara göz at",
    free: "Ücretsiz",
    priceUnits: {
      hour: (p) => `${p} / saat`,
      day: (p) => `${p} / gün`,
      month: (p) => `${p} / ay`,
      year: (p) => `${p} / yıl`,
      project: (p) => `${p} / proje`,
      from: (p) => `${p}'den başlayan`,
    },
    conditions: {
      new: "Yeni",
      used: "İkinci el",
      like_new: "Yeni gibi",
      good: "İyi",
      fair: "Orta",
      for_parts: "Parça niyetine / çalışmıyor",
      new_with_tags: "Etiketli yeni",
      new_without_tags: "Etiketsiz yeni",
    },
  },
  fa: {
    numberLocale: "fa-IR",
    rtl: true,
    contactSeller: "ارتباط با فروشنده",
    installHint: "بعد از نصب hemû، دوباره روی همان پیوند بزن تا این آگهی باز شود.",
    availableNow: "اکنون در دسترس",
    soldTitle: "این آگهی فروخته شده است",
    soldBody: "دیگر موجود نیست.",
    goneTitle: "آگهی در دسترس نیست",
    goneBody: "ممکن است فروخته یا حذف شده باشد.",
    browse: "مرور آگهی‌ها",
    free: "رایگان",
    priceUnits: {
      hour: (p) => `${p} / ساعت`,
      day: (p) => `${p} / روز`,
      month: (p) => `${p} / ماه`,
      year: (p) => `${p} / سال`,
      project: (p) => `${p} / پروژه`,
      from: (p) => `از ${p}`,
    },
    conditions: {
      new: "نو",
      used: "کارکرده",
      like_new: "در حد نو",
      good: "سالم",
      fair: "متوسط",
      for_parts: "برای قطعات / خراب",
      new_with_tags: "نو با برچسب",
      new_without_tags: "نو بدون برچسب",
    },
  },
});

const LANGUAGES = Object.keys(WORDS);

/** One text per language, of which the stylesheet shows one; a text that is the same in all of them is written once. */
export function localized(textFor) {
  const texts = LANGUAGES.map((language) => [language, textFor(WORDS[language], language)]);
  if (texts.every(([, text]) => text === texts[0][1])) return escapeHtml(texts[0][1]);
  return texts.map(([language, text]) => `<span data-l="${language}" lang="${language}">${escapeHtml(text)}</span>`).join("");
}

/** The app's placeDisplayName: the Kurdish name in the reader's script; for a neighbourhood, its city. */
export function placeName(location, words) {
  if (!location || typeof location !== "object") return "";
  const place = location.kind !== "city" && location.parentCity && typeof location.parentCity === "object"
    ? location.parentCity
    : location;
  const name = (words.rtl ? place.names?.sorani : place.names?.kurmanci) || place.name;
  return typeof name === "string" ? name.trim() : "";
}

/** The seller's own lines, each made safe by cleanText, with at most one empty line in a row. */
const paragraphs = (value) =>
  String(value ?? "").split(/\r\n?|[\n\u2028\u2029]/u).map(cleanText).join("\n").replace(/\n{3,}/gu, "\n\n").trim();

const APP_STORE_ID = "6805621903";
const APP_STORE = `https://apps.apple.com/app/id${APP_STORE_ID}`;
const ANDROID_PACKAGE = "krd.hemu.app";

/**
 * Google Play hands `referrer` to the app on its first launch, which then opens
 * this listing (mobile src/lib/installReferrer.ts reads exactly these keys, and
 * only the medium "listing").
 */
const googlePlay = (publicId, medium) =>
  `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}&referrer=${
    encodeURIComponent(`utm_source=hemu.krd&utm_medium=${medium}&utm_content=${publicId}`)
  }`;

/** Chrome opens the link in the app, or goes to Google Play when the app is missing. */
const androidIntent = (url, play) =>
  `intent://${url.slice("https://".length)}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${
    encodeURIComponent(play)
  };end`;

const STORE_ICONS = {
  apple: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c-.03-2.36 1.93-3.49 2.02-3.55-1.1-1.61-2.81-1.83-3.42-1.85-1.45-.15-2.84.86-3.57.86-.74 0-1.88-.84-3.09-.82-1.59.02-3.06.93-3.88 2.35-1.65 2.87-.42 7.12 1.19 9.45.79 1.14 1.73 2.42 2.96 2.38 1.19-.05 1.64-.77 3.08-.77s1.84.77 3.1.74c1.28-.02 2.09-1.16 2.87-2.31.9-1.32 1.28-2.6 1.3-2.67-.03-.01-2.5-.96-2.56-3.81zM14.7 5.6c.66-.8 1.1-1.9.98-3-.94.04-2.09.63-2.77 1.42-.61.7-1.14 1.83-1 2.9 1.06.08 2.13-.53 2.79-1.32z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.3 2.5a1.6 1.6 0 0 0-.8 1.4v16.2a1.6 1.6 0 0 0 .8 1.4l9-9.5-9-9.5Z" fill="#00D3FF"/><path d="m16.7 9.9-3.4 3.6 3.4 3.6 3.9-2.2c1.1-.63 1.1-2.17 0-2.8l-3.9-2.2Z" fill="#FFC400"/><path d="M4.3 2.5 13.3 12l3.4-3.6-10.5-6a1.63 1.63 0 0 0-1.9.1Z" fill="#00E58F"/><path d="m4.3 21.5 9-9.5 3.4 3.6-10.5 6a1.63 1.63 0 0 1-1.9-.1Z" fill="#FF4D67"/></svg>`,
};

const storeButton = (href, icon, name) =>
  `<a class="store" href="${escapeHtml(href)}" rel="noopener">${STORE_ICONS[icon]}<span><small>${
    localized((words) => words.availableNow)
  }</small><b dir="ltr">${name}</b></span></a>`;

const WORDMARK = `<svg class="wordmark" viewBox="5.6 -81.6 341.2 83.2" role="img" aria-label="hemû"><path d="M5.60 0L5.60-77L26.10-77L26.10 0L5.60 0M47-58.80Q55.30-58.80 61.05-55.50Q66.80-52.20 69.90-46.20Q73-40.20 73-32L73 0L52.50 0L52.50-29Q52.50-35.40 49.25-38.80Q46-42.20 39.90-42.20Q35.70-42.20 32.55-40.40Q29.40-38.60 27.75-35.30Q26.10-32 26.10-27.50L19.70-30.80Q20.90-39.90 24.80-46.15Q28.70-52.40 34.45-55.60Q40.20-58.80 47-58.80M117 1.60Q106.60 1.60 98.45-2.20Q90.30-6 85.60-12.85Q80.90-19.70 80.90-28.80Q80.90-37.70 85.40-44.45Q89.90-51.20 97.75-55Q105.60-58.80 115.50-58.80Q125.80-58.80 133.05-54.35Q140.30-49.90 144.25-41.80Q148.20-33.70 148.20-22.70L97.40-22.70L97.40-35L136.70-35L130-30.70Q129.60-35.10 127.80-38.15Q126-41.20 123.05-42.80Q120.10-44.40 116-44.40Q111.50-44.40 108.30-42.60Q105.10-40.80 103.30-37.65Q101.50-34.50 101.50-30.30Q101.50-24.90 103.95-21.15Q106.40-17.40 111.15-15.40Q115.90-13.40 122.80-13.40Q129.10-13.40 135.35-15.05Q141.60-16.70 146.70-19.70L146.70-6.70Q140.80-2.70 133.25-0.55Q125.70 1.60 117 1.60M158-37.40L154.20-57.10L174.70-57.10L178.40-34.30L178.40 0L158 0L158-37.40M198.10-58.80Q206-58.80 211.50-55.50Q217-52.20 219.90-46.20Q222.80-40.20 222.80-32L222.80 0L202.40 0L202.40-29Q202.40-35.40 199.50-38.80Q196.60-42.20 191.10-42.20Q187.20-42.20 184.35-40.40Q181.50-38.60 179.95-35.30Q178.40-32 178.40-27.50L172.10-30.80Q173.30-39.90 177-46.15Q180.70-52.40 186.15-55.60Q191.60-58.80 198.10-58.80M242.40-58.80Q250.30-58.80 255.85-55.50Q261.40-52.20 264.30-46.20Q267.20-40.20 267.20-32L267.20 0L246.80 0L246.80-29Q246.80-35.40 243.90-38.80Q241-42.20 235.50-42.20Q231.60-42.20 228.75-40.40Q225.90-38.60 224.35-35.30Q222.80-32 222.80-27.50L216.50-30.80Q217.70-39.90 221.35-46.15Q225-52.40 230.50-55.60Q236-58.80 242.40-58.80" fill="currentColor"/><path d="M302.30 1.60Q294.30 1.60 288.65-1.70Q283-5 280-11.05Q277-17.10 277-25.20L277-57.10L297.40-57.10L297.40-28.10Q297.40-21.80 300.50-18.40Q303.60-15 309.40-15Q313.70-15 316.60-16.75Q319.50-18.50 321.10-21.80Q322.70-25.10 322.70-29.70L329-26.40Q327.90-17.30 324.05-11.05Q320.20-4.80 314.60-1.60Q309 1.60 302.30 1.60M346.80 0L326.40 0L322.70-22.90L322.70-57.10L343.10-57.10L343.10-19.70L346.80 0M286-62.70L300.30-81.60L321.20-81.60L335.50-62.70L319.40-62.70L306-76.60L315.50-76.60L302.20-62.70" fill="#F37C20"/></svg>`;

const languageRules = LANGUAGES.map((language) => `html[data-lang="${language}"] [data-l="${language}"]`).join(",");

const STYLE = `
:root{--canvas:#F5F4F1;--sunk:#ECEAE3;--ink:#1A1A1A;--muted:#736C64;--orange:#F37C20;color-scheme:light;background:var(--canvas)}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;background:var(--canvas);color:var(--ink);
  font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-text-size-adjust:100%}
[data-l]{display:none}
${languageRules}{display:inline}
header,main,footer{width:100%;max-width:560px;margin:0 auto;padding-inline:max(16px,env(safe-area-inset-left),env(safe-area-inset-right))}
header{padding-top:16px;padding-bottom:4px}
header a{display:inline-block;color:var(--ink)}
.wordmark{display:block;width:88px;aspect-ratio:341.2/83.2}
main{flex:1 0 auto;padding-top:12px;padding-bottom:20px}
.price{margin:0;font-size:36px;line-height:1.15;font-weight:750;letter-spacing:-.02em;overflow-wrap:anywhere}
h1{margin:6px 0 0;font-size:20px;line-height:1.35;font-weight:650;overflow-wrap:anywhere}
.facts{margin:6px 0 0;font-size:15px;line-height:1.4;color:var(--muted)}
.photos{display:flex;gap:8px;margin-top:16px;margin-inline:calc(-1*max(16px,env(safe-area-inset-left),env(safe-area-inset-right)));
  padding-inline:max(16px,env(safe-area-inset-left),env(safe-area-inset-right));overflow-x:auto;scroll-snap-type:x mandatory;
  scroll-padding-inline:16px;scrollbar-width:none;list-style:none}
.photos::-webkit-scrollbar{display:none}
.photos li{flex:0 0 88%;scroll-snap-align:start}
.photos li:only-child{flex-basis:100%}
.photos img{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:24px;background:var(--sunk)}
.about{margin:18px 0 0;font-size:16px;line-height:1.55;white-space:pre-line;overflow-wrap:anywhere;text-align:start}
footer{position:sticky;bottom:0;padding-top:12px;padding-bottom:max(14px,env(safe-area-inset-bottom));background:var(--canvas)}
.cta{display:flex;align-items:center;justify-content:center;gap:9px;min-height:56px;padding:12px 22px;border-radius:28px;background:var(--orange);
  color:#FFFFFF;font-size:17px;font-weight:650;text-align:center;text-decoration:none}
.cta svg{width:21px;height:21px;flex:none}
.hint{margin:10px 0 0;font-size:13px;line-height:1.45;text-align:center;color:var(--muted);text-wrap:balance}
.stores{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
.store{display:flex;align-items:center;justify-content:center;gap:10px;height:56px;padding:0 22px 0 18px;border-radius:14px;background:var(--ink);
  color:#FFFFFF;text-decoration:none}
.store svg{width:26px;height:26px;flex:none}
.store span{line-height:1.2}
.store small{display:block;font-size:11px;font-weight:500;opacity:.78}
.store b{display:block;font-size:19px;font-weight:650;letter-spacing:-.01em}
[data-for="ios"],[data-for="android"],html[data-os] [data-for="any"]{display:none}
html[data-os="ios"] [data-for="ios"],html[data-os="android"] [data-for="android"]{display:block}
.gone{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.gone h1{font-size:24px;text-align:center}
.gone p{margin:8px 0 24px;font-size:16px;line-height:1.5;color:var(--muted)}
.gone .cta{min-width:240px}
@media (min-width:600px){.price{font-size:42px}.photos{margin-inline:0;padding-inline:0}}
`;

export const page = ({ head, main, footer = "", style = "" }) => `<!doctype html>
<html lang="ckb" dir="rtl" data-lang="ckb">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <meta name="theme-color" content="#F5F4F1" />
    <meta name="robots" content="noindex" />
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon.png" />
${head}    <script src="/lang.js"></script>
    <style>${STYLE}${style}</style>
  </head>
  <body>
    <header><a href="/">${WORDMARK}</a></header>
${main}
${footer}  </body>
</html>
`;

const CHAT_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.6a8.1 8.1 0 0 1-8.4 7.8 9 9 0 0 1-3.6-.75L4 20l1.3-3.7a7.4 7.4 0 0 1-1.7-4.7 8.1 8.1 0 0 1 8.5-7.8 8.1 8.1 0 0 1 8.4 7.8Z"/></svg>`;

const contactButton = (href, hint) =>
  `<a class="cta" href="${escapeHtml(href)}">${CHAT_ICON}<span>${localized((words) => words.contactSeller)}</span></a>
        <p class="hint">${localized(hint)}</p>`;

/** Safari draws this banner itself: it opens the link when hemû is installed and the App Store when it is not. */
export const appBanner = (url) =>
  `    <meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}, app-argument=${escapeHtml(url)}" />\n`;

/** The button that leads to `url` in the app, for each kind of device. `medium` and `publicId` name the item to Google Play. */
export function appFooter({ url, medium, publicId, hint }) {
  const play = googlePlay(publicId, medium);
  return `    <footer>
      <div data-for="ios">
        ${contactButton(APP_STORE, hint)}
      </div>
      <div data-for="android" data-play="${escapeHtml(play)}">
        ${contactButton(androidIntent(url, play), hint)}
      </div>
      <div data-for="any">
        <div class="stores">${storeButton(APP_STORE, "apple", "App Store")}${storeButton(play, "play", "Google Play")}</div>
      </div>
    </footer>
    <script src="/listing.js"></script>
`;
}

/** The page of an active listing. `card` holds its preview tags and its address, `photos` its public photos. */
export function listingPage({ listing, photos, card }) {
  const publicId = card.url.slice(card.url.lastIndexOf("/") + 1);
  const price = localized((words) => formatPrice(listing, words));
  const facts = localized((words) =>
    [placeName(listing.location, words), words.conditions[listing.condition]].filter(Boolean).join(" · "));
  const slides = photos.map(({ url }, index) =>
    `<li><img src="${escapeHtml(url)}" alt="${index ? "" : escapeHtml(cleanText(listing.title))}"${index ? ' loading="lazy"' : ""} /></li>`);
  const about = paragraphs(listing.description);
  return page({
    head: `${renderTags(card)}${appBanner(card.url)}`,
    main: `    <main>
      ${price ? `<p class="price">${price}</p>` : ""}
      <h1><bdi>${escapeHtml(cleanText(listing.title))}</bdi></h1>
      ${facts ? `<p class="facts">${facts}</p>` : ""}
      ${slides.length ? `<ul class="photos">${slides.join("")}</ul>` : ""}
      ${about ? `<p class="about" dir="auto">${escapeHtml(about)}</p>` : ""}
    </main>`,
    footer: appFooter({ url: card.url, medium: "listing", publicId, hint: (words) => words.installHint }),
  });
}

/** The page of a listing that is sold, or that nobody can see any more. `tags` are its preview tags. */
export function goneListingPage({ sold, tags }) {
  return page({
    head: tags,
    main: `    <main class="gone">
      <h1>${localized((words) => (sold ? words.soldTitle : words.goneTitle))}</h1>
      <p>${localized((words) => (sold ? words.soldBody : words.goneBody))}</p>
      <a class="cta" href="/app">${localized((words) => words.browse)}</a>
    </main>`,
  });
}
