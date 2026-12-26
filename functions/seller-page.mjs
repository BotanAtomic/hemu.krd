// The page behind a shared seller link (/<username> or /u/<id>), for a visitor
// who does not have hemû: the seller, their listings, and one button that leads
// to them in the app. It shares its shape with the listing page: one CDN copy
// for everybody, every text in the six languages. It never says whether the
// seller gave a phone number.
import { appBanner, appFooter, localized, page, placeName } from "./listing-page.mjs";
import { compactUuid, escapeHtml, formatPrice, renderTags, shareableUsername, truncate } from "./preview.mjs";

/** The app's own wording (mobile locales/<language>/common.json), but for `hint`, which only the site shows. */
export const SELLER_WORDS = Object.freeze({
  ckb: {
    memberSince: (year) => `ئەندام لە ساڵی ${year}ەوە`,
    listings: { other: (n) => `${n} ڕیکلام` },
    sold: "فرۆشراو",
    empty: "ئێستا هیچ ڕیکلامێکی نییە",
    hint: "دوای دامەزراندنی ئەپی hemû، دووبارە کرتە لە هەمان بەستەر بکە بۆ بینینی ئەم فرۆشیارە لە ئەپەکەدا.",
  },
  ku: {
    memberSince: (year) => `Ji ${year} ve endam e`,
    listings: { other: (n) => `${n} reklam` },
    sold: "firotî",
    empty: "Niha tiştek nehatiye lîstekirin",
    hint: "Piştî ku te hemû saz kir, dîsa li heman girêdanê bitikîne da ku ev firoşkar vebe.",
  },
  en: {
    memberSince: (year) => `Member since ${year}`,
    listings: { one: (n) => `${n} listing`, other: (n) => `${n} listings` },
    sold: "sold",
    empty: "Nothing listed right now",
    hint: "Once hemû is installed, tap the same link again to open this seller.",
  },
  ar: {
    memberSince: (year) => `عضو منذ ${year}`,
    listings: {
      zero: () => "لا إعلانات",
      one: () => "إعلان واحد",
      two: () => "إعلانان",
      few: (n) => `${n} إعلانات`,
      many: (n) => `${n} إعلانًا`,
      other: (n) => `${n} إعلان`,
    },
    sold: "مباعة",
    empty: "لا توجد إعلانات الآن",
    hint: "بعد تثبيت hemû، اضغط على الرابط نفسه مرة أخرى لفتح صفحة هذا البائع.",
  },
  tr: {
    memberSince: (year) => `${year}'den beri üye`,
    listings: { other: (n) => `${n} ilan` },
    sold: "satılan",
    empty: "Şu anda ilan yok",
    hint: "hemû’yu yükledikten sonra bu satıcıyı açmak için aynı bağlantıya tekrar dokun.",
  },
  fa: {
    memberSince: (year) => `عضو از ${year}`,
    listings: { other: (n) => `${n} آگهی` },
    sold: "فروخته‌شده",
    empty: "اکنون آگهی‌ای وجود ندارد",
    hint: "بعد از نصب hemû، دوباره روی همان پیوند بزن تا صفحهٔ این فروشنده باز شود.",
  },
});

const STYLE = `
.seller{display:flex;align-items:center;gap:14px}
.avatar{flex:none;display:grid;place-items:center;width:72px;height:72px;border-radius:50%;object-fit:cover;background:var(--sunk);
  color:var(--muted);font-size:30px;font-weight:700}
.seller div{min-width:0}
.seller h1{margin:0;font-size:25px;line-height:1.25;font-weight:750}
.handle{margin:2px 0 0;font-size:15px;color:var(--muted)}
.seller+.facts{margin-top:12px}
.counts{margin:4px 0 0;font-size:15px;line-height:1.4;font-weight:600}
.shop{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 10px;margin:18px 0 0;padding:0;list-style:none}
.shop a{display:block;color:inherit;text-decoration:none}
.shop img,.shop i{display:block;width:100%;aspect-ratio:1;object-fit:cover;border-radius:20px;background:var(--sunk)}
.shop b{display:block;margin-top:8px;font-size:17px;line-height:1.3;font-weight:750;overflow-wrap:anywhere}
.shop p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin:2px 0 0;font-size:14px;line-height:1.4;
  overflow-wrap:anywhere}
.shop small{display:block;margin-top:2px;font-size:13px;color:var(--muted)}
.empty{margin:56px 0;font-size:16px;text-align:center;color:var(--muted)}
@media (min-width:600px){.shop{grid-template-columns:repeat(3,minmax(0,1fr))}}
`;

const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);

function shopItem(listing, index) {
  const price = localized((words) => formatPrice(listing, words));
  const place = localized((words) => placeName(listing.location, words));
  const photo = listing.photo ? `<img src="${escapeHtml(listing.photo)}" alt=""${index > 3 ? ' loading="lazy"' : ""} />` : "<i></i>";
  return `<li><a href="/listing/${compactUuid(listing.id)}">${photo}${price ? `<b>${price}</b>` : ""}<p><bdi>${
    escapeHtml(truncate(listing.title, 100))
  }</bdi></p>${place ? `<small>${place}</small>` : ""}</a></li>`;
}

/** The page of a seller. `card` holds its preview tags and its address, `listings` the active listings, `avatar` a public photo or null. */
export function sellerPage({ profile, listings, avatar, card, id }) {
  const username = shareableUsername(profile.username);
  const name = truncate(profile.name, 60) || `@${username}`;
  const { active, sold } = profile.stats ?? {};
  const joined = new Date(profile.joinedAt ?? Number.NaN).getUTCFullYear();
  const facts = localized((words, language) => {
    const year = joined && new Intl.NumberFormat(words.numberLocale, { useGrouping: false }).format(joined);
    return [placeName(profile.location, words), year && SELLER_WORDS[language].memberSince(year)].filter(Boolean).join(" · ");
  });
  const counts = localized((words, language) => {
    const { listings: forms, sold: soldLabel } = SELLER_WORDS[language];
    const number = new Intl.NumberFormat(words.numberLocale);
    const plural = forms[new Intl.PluralRules(language).select(count(active))] ?? forms.other;
    return [count(active) && plural(number.format(active)), count(sold) && `${number.format(sold)} ${soldLabel}`].filter(Boolean).join(" · ");
  });
  return page({
    style: STYLE,
    head: `${renderTags(card)}${appBanner(card.url)}`,
    main: `    <main>
      <div class="seller">
        ${avatar ? `<img class="avatar" src="${escapeHtml(avatar)}" alt="" />` : `<span class="avatar" aria-hidden="true">${escapeHtml(Array.from(name.replace(/^@/u, ""))[0].toUpperCase())}</span>`}
        <div>
          <h1><bdi>${escapeHtml(name)}</bdi></h1>
          ${username ? `<p class="handle"><bdi dir="ltr">@${escapeHtml(username)}</bdi></p>` : ""}
        </div>
      </div>
      ${facts ? `<p class="facts">${facts}</p>` : ""}
      ${counts ? `<p class="counts">${counts}</p>` : ""}
      ${listings.length ? `<ul class="shop">${listings.map(shopItem).join("")}</ul>` : `<p class="empty">${localized((_, language) => SELLER_WORDS[language].empty)}</p>`}
    </main>`,
    footer: appFooter({ url: card.url, medium: "profile", publicId: compactUuid(id), hint: (_, language) => SELLER_WORDS[language].hint }),
  });
}
