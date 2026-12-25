import { readFileSync } from 'node:fs';
import { link, readSite } from './link.js';

/** One HTML file with the viewer, the styles and the data inside. It makes no network requests. */
export function build(data) {
  const font = readFileSync(new URL('../web/fonts/pixelify-sans.woff2', import.meta.url)).toString('base64');
  const styles = readSite('/style.css').replace(/^@font-face\{font-family:Geist.*$/m, '').replace('fonts/pixelify-sans.woff2', 'data:font/woff2;base64,' + font);
  return readSite('/index.html')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src blob: data:; font-src data:; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'">`)
    .replace(/^<(?:link|meta property|meta name="twitter)[^>]*>(?:<meta[^>]*>)?\n/gm, '')
    .replace('<body class="home">', '<body class="city offline">')
    .replace('</head>', () => `<style>${styles}</style>\n</head>`)
    .replace('<script id="data" type="application/json"></script>', () => `<script id="data" type="application/json">${JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')}</script>`)
    .replace('<script type="module" src="js/app.js"></script>', () => `<script type="module">${link('/js/app.js')}</script>`);
}
