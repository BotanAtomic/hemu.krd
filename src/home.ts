import { LANGS, T, type Lang, type Strings } from './translations.ts';
import labels from '../functions/catalog-labels.json' with { type: 'json' };
import { STEPS } from './tour.ts';

export const languages = Object.keys(LANGS) as Lang[];
const tag = (lang: Lang) => lang === 'ckb' ? 'ku-Arab' : lang === 'ku' ? 'ku-Latn' : lang;
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

// A single site identity lives on the domain home.
const identity = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite', '@id': 'https://hemu.krd/#website', url: 'https://hemu.krd/',
      name: 'hemû', alternateName: 'Hemu', publisher: { '@id': 'https://hemu.krd/#organization' },
    },
    {
      '@type': 'Organization', '@id': 'https://hemu.krd/#organization', url: 'https://hemu.krd/',
      name: 'hemû', alternateName: 'Hemu', logo: 'https://hemu.krd/brand-assets/hemu.png',
    },
  ],
};

// Render before Vite resolves the screen image and bundles the shared tour.
export function renderHome(template: string, fixed?: Lang): string {
  const lang = fixed ?? 'ckb';
  const t = T[lang];
  const meta = LANGS[lang];
  const url = fixed ? `https://hemu.krd/${lang}/home` : 'https://hemu.krd/';
  const links = [
    `<link rel="canonical" href="${url}" />`,
    ...languages.map((l) => `<link rel="alternate" hreflang="${tag(l)}" href="https://hemu.krd/${l}/home" />`),
    '<link rel="alternate" hreflang="x-default" href="https://hemu.krd/" />',
  ];
  if (!fixed) links.push(`<script type="application/ld+json">${JSON.stringify(identity)}</script>`);
  const nav = languages.map((l) =>
    `<a lang="${l}" dir="${LANGS[l].dir}" hreflang="${tag(l)}" href="/${l}/home">${escape(LANGS[l].name)}</a>`);
  const captions = STEPS.slice(1).map(({ at, tone }) => {
    const { title, body } = t.steps[at - 1];
    return `<section class="cap" data-tone="${tone}"><h2>${escape(title)}</h2><p class="body">${escape(body)}</p></section>`;
  });
  const catalog = Object.entries(labels[lang]).map(([slug, label]) =>
    `<a data-catalog="${slug}" href="/${lang}/${slug}">${escape(label)}</a>`);
  const html = template
    .replace('<!-- catalog-links -->', catalog.join(' '))
    .replace('<!-- home-links -->', links.join('\n    '))
    .replace('<!-- tour-captions -->', () => captions.join('\n            '))
    .replace('<!-- home-languages -->', `<nav class="languages" aria-label="${escape(t.languageLabel)}">${nav.join(' ')}</nav>`);
  if (!fixed) return html;

  const title = escape(t.pageTitle ?? `hemû — ${t.headline}`);
  const description = escape(`${t.subheadline} ${t.downloadHint}`);
  return html
    .replace(/<html [^>]+>/, `<html lang="${meta.tag}" dir="${meta.dir}" data-lang="${lang}" data-home="${lang}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${title}</title>`)
    .replace(/((?:name="description"|property="og:description") content=")[^"]*/g, (_, prefix) => prefix + description)
    .replace(/(property="og:title" content=")[^"]*/, (_, prefix) => prefix + title)
    .replace(/(property="og:url" content=")[^"]*/, (_, prefix) => prefix + url)
    .replace(/(data-t="(\w+)">)[^<]*/g, (_, prefix, key: Exclude<keyof Strings, 'steps' | 'alert' | 'pageTitle'>) =>
      prefix + escape(t[key]))
    .replace(/(id="languageName"[^>]*>)[^<]*/, (_, prefix) => prefix + escape(meta.name))
    .replace(/(id="language" aria-label=")[^"]*/, (_, prefix) => prefix + escape(t.languageLabel))
    .replace(/<option value="(\w+)"(?: selected)?>/g, (_, l) => `<option value="${l}"${l === lang ? ' selected' : ''}>`)
    .replace(/(aria-label="(?:App Store|Google Play) — )[^"]*/g, (_, prefix) => prefix + escape(t.availableNow))
    .replace('01-home-ckb.webp', `01-home-${lang}.webp`)
    .replace('alt="hemû"', `alt="hemû — ${escape(t.headline)}"`);
}
