import { defineConfig } from 'vite';
import { languages, renderHome } from './src/home.ts';

// Each localized entry shares the root template and the same JS, CSS and image assets.
const pages = new Map(languages.map((lang) => [`${lang}/home.html`, lang]));
let root: string;

export default defineConfig({
  base: '/',
  plugins: [{
    name: 'localized-homes',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      if (pages.has(id)) return `${root}/${id}`;
    },
    async load(id) {
      if (pages.has(id.slice(root.length + 1))) {
        return this.fs.readFile(`${root}/index.html`, { encoding: 'utf8' });
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const path = (ctx.originalUrl?.split('?')[0] ?? ctx.path).slice(1).replace(/\/$/, '');
        const lang = pages.get(path) ?? pages.get(`${path}.html`);
        if (lang || ctx.path === '/index.html') return renderHome(html, lang);
      },
    },
  }],
  build: {
    rollupOptions: {
      input: ['index.html', 'app/index.html', ...pages.keys()],
    },
  },
});
