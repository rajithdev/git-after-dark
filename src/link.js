// A module linker in a few lines. The offline page must be one file, because browsers refuse
// module imports from file:// addresses. It understands the import and export forms used here, no more.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const root = new URL('..', import.meta.url);
/** Site paths look like /js/app.js and /src/city.js. On disk the first kind lives in web/. */
export const readSite = path => readFileSync(new URL((path.startsWith('/src/') ? '.' : './web') + path, root), 'utf8').replaceAll('\r\n', '\n'); // Windows checkouts may use CRLF

export function link(entry) {
  const done = new Map(), order = [];
  (function visit(path) {
    if (done.has(path)) return;
    done.set(path, 'm' + done.size);
    let code = readSite(path);
    const exported = [];
    code = code.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?/gm, (_, names, from) => {
      const target = posix.join(posix.dirname(path), from);
      visit(target);
      return `const {${names.replace(/\s+as\s+/g, ': ')}} = ${done.get(target)};`;
    });
    code = code.replace(/^export\s+((?:async\s+)?function\*?|class|const|let)\s+(\w+)/gm, (_, kind, name) => { exported.push(name); return kind + ' ' + name; });
    if (/^\s*(import|export)\b/m.test(code)) throw Error('Unsupported import or export in ' + path);
    order.push(`const ${done.get(path)} = (() => {\n${code}\nreturn {${exported.join(', ')}};\n})();`);
  })(entry);
  return order.join('\n').replaceAll('</script', '<\\/script');
}
