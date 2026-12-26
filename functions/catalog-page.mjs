import { WORDMARK, WORDS } from "./listing-page.mjs";
import { escapeHtml, formatPrice, SITE_ORIGIN } from "./preview.mjs";

const copy = {
  ckb: {
    name: "کوردی — سۆرانی", tag: "ku-Arab", home: "سەرەکی", latest: "نوێترین ڕیکلامەکان",
    cars: "ئۆتۆمبێل بۆ فرۆشتن لە هەولێر", houses: "خانوو بۆ فرۆشتن لە هەولێر", apartments: "ئەپارتمان بۆ کرێ لە هەولێر",
    descriptionCars: "لە hemû نرخ و وێنەی ئەو ئۆتۆمبێلانە بەراورد بکە کە لە هەولێر بۆ فرۆشتن دانراون.",
    descriptionHouses: "لە hemû نرخ و وێنەی ئەو خانووانە بەراورد بکە کە لە هەولێر بۆ فرۆشتن دانراون.",
    descriptionApartments: "لە hemû نرخ و وێنەی ئەو ئەپارتمانانە بەراورد بکە کە لە هەولێر بۆ کرێ دانراون.",
    all: "هەموو ئۆتۆمبێلەکان", make: (name) => name + " لە هەولێر", other: "ڕیکلامی زیاتر لە هەولێر",
    price: "نرخەکە لە فرۆشیار بپرسە", empty: "ئێستا هیچ ڕیکلامێک بەردەست نییە.",
    unavailable: "تکایە دواتر دووبارە هەوڵ بدەرەوە.", more: "پەڕەی دواتر",
  },
  ku: {
    name: "Kurdî — Kurmancî", tag: "ku-Latn", home: "Destpêk", latest: "Reklamên herî nû",
    cars: "Otomobîlên ji bo firotinê li Hewlêrê", houses: "Xaniyên ji bo firotinê li Hewlêrê", apartments: "Apartmanên bi kirê li Hewlêrê",
    descriptionCars: "Buhayê û wêneyên otomobîlên li Hewlêrê li ser hemû berawird bike.",
    descriptionHouses: "Buhayê û wêneyên xaniyên li Hewlêrê yên ji bo firotinê li ser hemû berawird bike.",
    descriptionApartments: "Buhayê û wêneyên apartmanên bi kirê li Hewlêrê li ser hemû berawird bike.",
    all: "Hemû otomobîl", make: (name) => `${name} li Hewlêrê`, other: "Reklamên din li Hewlêrê",
    price: "Buhayê ji firoşkar bipirse", empty: "Niha tu reklam tune.", unavailable: "Paşê dîsa biceribîne.", more: "Rûpela din",
  },
  en: {
    name: "English", home: "Home", latest: "Latest listings",
    cars: "Cars for sale in Erbil", houses: "Houses for sale in Erbil", apartments: "Apartments for rent in Erbil",
    descriptionCars: "Compare prices, model years and photos of cars listed in Erbil (Hewler) on hemû.",
    descriptionHouses: "Compare prices, floor areas and photos of houses for sale in Erbil (Hawler) on hemû.",
    descriptionApartments: "Compare prices, floor areas and photos of apartments for rent in Erbil (Hewler) on hemû.",
    all: "All cars", make: (name) => `${name} cars for sale in Erbil`, other: "More in Erbil",
    price: "Ask the seller for the price", empty: "No listings available right now.", unavailable: "Please try again later.", more: "Next page",
  },
  ar: {
    name: "العربية", home: "الرئيسية", latest: "أحدث الإعلانات",
    cars: "سيارات للبيع في أربيل", houses: "بيوت للبيع في أربيل", apartments: "شقق للإيجار في أربيل",
    descriptionCars: "قارن أسعار وصور السيارات المعروضة للبيع في أربيل على hemû.",
    descriptionHouses: "قارن أسعار ومساحات وصور البيوت المعروضة للبيع في أربيل على hemû.",
    descriptionApartments: "قارن أسعار ومساحات وصور الشقق المعروضة للإيجار في أربيل على hemû.",
    all: "كل السيارات", make: (name) => `سيارات ${name} للبيع في أربيل`, other: "المزيد في أربيل",
    price: "اسأل البائع عن السعر", empty: "لا توجد إعلانات متاحة الآن.", unavailable: "يرجى المحاولة لاحقًا.", more: "الصفحة التالية",
  },
  tr: {
    name: "Türkçe", home: "Ana sayfa", latest: "En yeni ilanlar",
    cars: "Erbil’de satılık otomobiller", houses: "Erbil’de satılık evler", apartments: "Erbil’de kiralık daireler",
    descriptionCars: "Erbil’de satılık otomobillerin fiyatlarını, model yıllarını ve fotoğraflarını hemû’da karşılaştır.",
    descriptionHouses: "Erbil’de satılık evlerin fiyatlarını, büyüklüklerini ve fotoğraflarını hemû’da karşılaştır.",
    descriptionApartments: "Erbil’de kiralık dairelerin fiyatlarını, büyüklüklerini ve fotoğraflarını hemû’da karşılaştır.",
    all: "Tüm otomobiller", make: (name) => `Erbil’de satılık ${name} otomobiller`, other: "Erbil’deki diğer ilanlar",
    price: "Fiyatı satıcıya sor", empty: "Şu an ilan yok.", unavailable: "Lütfen daha sonra tekrar dene.", more: "Sonraki sayfa",
  },
  fa: {
    name: "فارسی", home: "خانه", latest: "تازه‌ترین آگهی‌ها",
    cars: "خودرو برای فروش در اربیل", houses: "خانه برای فروش در اربیل", apartments: "آپارتمان اجاره‌ای در اربیل",
    descriptionCars: "قیمت، سال ساخت و عکس خودروهای فروشی اربیل را در hemû مقایسه کنید.",
    descriptionHouses: "قیمت، متراژ و عکس خانه‌های فروشی اربیل را در hemû مقایسه کنید.",
    descriptionApartments: "قیمت، متراژ و عکس آپارتمان‌های اجاره‌ای اربیل را در hemû مقایسه کنید.",
    all: "همه خودروها", make: (name) => `خودروهای ${name} در اربیل`, other: "آگهی‌های بیشتر در اربیل",
    price: "قیمت را از فروشنده بپرسید", empty: "در حال حاضر آگهی موجود نیست.", unavailable: "لطفاً بعداً دوباره تلاش کنید.", more: "صفحه بعد",
  },
};

export const languages = Object.keys(copy);
const makes = { "cars/toyota": "Toyota", "cars/hyundai": "Hyundai", "cars/kia": "Kia" };
const categories = ["cars", "houses", "apartments-for-rent"];

const style = `
*{box-sizing:border-box}
body{margin:auto;padding:0 20px 48px;max-width:1120px;background:#F5F4F1;color:#1A1A1A;font:16px/1.45 system-ui,sans-serif}
a{color:inherit;text-decoration:none}
a:focus-visible,summary:focus-visible{outline:3px solid #AB4600;outline-offset:3px}
header,nav,.filters{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
header{min-height:80px;justify-content:space-between;border-bottom:1px solid #DEDAD2}
.wordmark{display:block;width:94px;fill:#F37C20}
details{position:relative;font-size:15px}
summary{padding:10px;cursor:pointer}
details nav{position:absolute;inset-inline-end:0;top:100%;background:white;min-width:190px;box-shadow:0 6px 26px #0001;padding:8px;border-radius:16px}
details a{display:block;padding:9px 14px;width:100%;border-radius:8px}
details a:hover,details a[aria-current]{background:#F5F4F1}
h1{font-size:clamp(28px,4vw,44px);line-height:1.25;letter-spacing:-.03em;margin:36px 0 8px;text-wrap:balance}
p{margin:0;color:#615D57}
.filters{margin:24px 0}
.filters a,.more,footer a{border:1px solid #D9D5CD;border-radius:32px;padding:10px 18px;font-size:15px;font-weight:600;background:white}
.filters a:hover,footer a:hover{border-color:#1A1A1A}
.filters [aria-current]{background:#1A1A1A;color:white;border-color:#1A1A1A}
h2{font-size:20px;margin:32px 0 16px}
.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:26px 18px}
.grid a{min-width:0}
img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:16px;background:#ECEAE3;margin-bottom:10px}
.grid a:hover img{box-shadow:0 0 0 2px #F37C20}
strong,span,small{display:block;overflow-wrap:anywhere}
strong{font-size:19px;line-height:1.35}
span{margin:3px 0;font-weight:500;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
small{color:#655F58;font-size:14px}
.more{display:block;margin:32px auto 0;width:fit-content;background:#F37C20;border:0;padding:13px 30px}
footer{margin-top:42px;border-top:1px solid #DEDAD2}
@media(max-width:900px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){
  body{padding:0 16px 32px}header{min-height:66px}.wordmark{width:80px}h1{margin-top:24px}
  .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:22px 12px}
  .filters{gap:6px;margin:20px 0}.filters a{font-size:14px;padding:10px}
  h2{margin:24px 0 12px;font-size:18px}strong{font-size:17px}span,p{font-size:15px}
  img{border-radius:12px}
}`;

function cardHtml(card, lang, i) {
  const local = (value) => escapeHtml(lang === "ckb" ? value.replace(/[0-9]/gu, (d) => "٠١٢٣٤٥٦٧٨٩"[d]) : value);
  const price = formatPrice(card, WORDS[lang]) || copy[lang].price;
  const detail = card.detail && !card.title.toLowerCase().includes(card.detail.toLowerCase()) ? card.detail : "";
  return `<a href="/listing/${card.id}">
      <img src="${escapeHtml(card.photo)}" alt="" width="480" height="360" decoding="async"${i >= 4 ? ' loading="lazy"' : ""}>
      <strong>${local(price)}</strong>
      <span dir="auto">${local(card.title)}</span>
      ${detail ? `<small dir="auto">${local(detail)}</small>` : ""}
    </a>`;
}

export function catalogPage({ lang, slug, data, cursor, robots }) {
  const t = copy[lang];
  const titles = { cars: t.cars, houses: t.houses, "apartments-for-rent": t.apartments };
  const make = makes[slug];
  const title = make ? t.make(make) : titles[slug];
  const summary = slug === "houses" ? t.descriptionHouses : slug === "apartments-for-rent" ? t.descriptionApartments : t.descriptionCars;
  const description = make ? title + " · " + summary : summary;
  const path = (language, section = slug) => `/${language}/erbil/${section}`;
  const canonical = SITE_ORIGIN + path(lang);
  const link = (section, label) => `<a href="${path(lang, section)}"${slug === section && !cursor ? ' aria-current="page"' : ""}>${label}</a>`;
  const alternatives = languages.map((language) =>
    `<link rel="alternate" hreflang="${copy[language].tag ?? language}" href="${SITE_ORIGIN}${path(language)}">`).join("\n  ");
  const menu = languages.map((language) =>
    `<a lang="${language}" dir="auto" href="${path(language)}"${language === lang ? ' aria-current="page"' : ""}>${copy[language].name}</a>`).join("");
  const filters = slug.startsWith("cars") ? `<nav class="filters">${link("cars", t.all)}${Object.entries(makes).map(([section, name]) => link(section, name)).join("")}</nav>` : "";
  const others = categories.filter((section) => section !== slug && !(make && section === "cars")).map((section) => link(section, titles[section])).join("");
  return `<!doctype html>
<html lang="${lang}" dir="${WORDS[lang].rtl ? "rtl" : "ltr"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | hemû</title>
  <meta name="description" content="${description}">
  <meta name="robots" content="${robots}">
  <link rel="icon" href="/favicon.png">
  ${cursor ? "" : `<link rel="canonical" href="${canonical}">
  ${alternatives}
  <link rel="alternate" hreflang="x-default" href="${SITE_ORIGIN}${path("en")}">`}
  <meta property="og:title" content="${title} | hemû">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${SITE_ORIGIN}/og.jpg">
  <meta property="og:url" content="${canonical}">
  <style>${style}</style>
</head>
<body>
  <header>
    <a href="/${lang}/home" aria-label="hemû · ${t.home}">${WORDMARK}</a>
    <details><summary>${t.name}</summary><nav>${menu}</nav></details>
  </header>
  <main>
    <h1>${cursor ? link(slug, title) : title}</h1>
    <p>${summary}</p>
    ${filters}
    <h2>${t.latest}</h2>
    ${data?.cards.length ? `<div class="grid" data-nosnippet>${data.cards.map((card, i) => cardHtml(card, lang, i)).join("\n    ")}</div>` : `<p>${data ? t.empty : t.unavailable}</p>`}
    ${data?.more ? `<a class="more" rel="next nofollow" href="${path(lang)}?cursor=${data.more}">${t.more}</a>` : ""}
  </main>
  <footer><h2>${t.other}</h2><nav>${others}</nav></footer>
  <script src="/listing.js"></script>
</body>
</html>`;
}
