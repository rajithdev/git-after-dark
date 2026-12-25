// Colours follow GitHub's language colours. Extensions cover what people actually commit.
const table = {
  JavaScript: ['#f1e05a', 'js mjs cjs jsx'], TypeScript: ['#3178c6', 'ts tsx mts cts'], Python: ['#3572a5', 'py pyi pyx'], Java: ['#b07219', 'java'], Go: ['#00add8', 'go'],
  Rust: ['#dea584', 'rs'], C: ['#8f9bb3', 'c h'], 'C++': ['#f34b7d', 'cc cpp cxx hpp hh'], 'C#': ['#178600', 'cs'], Ruby: ['#cc342d', 'rb erb rake'], PHP: ['#4f5d95', 'php'],
  Swift: ['#f05138', 'swift'], Kotlin: ['#a97bff', 'kt kts'], Dart: ['#00b4ab', 'dart'], Scala: ['#c22d40', 'scala sc'], Elixir: ['#6e4a7e', 'ex exs'], Erlang: ['#b83998', 'erl'],
  Haskell: ['#5e5086', 'hs'], Clojure: ['#db5855', 'clj cljs'], Lua: ['#4a5cc9', 'lua'], Perl: ['#0298c3', 'pl pm'], R: ['#198ce7', 'r'], Julia: ['#a270ba', 'jl'], Zig: ['#ec915c', 'zig'],
  Nim: ['#ffc200', 'nim'], OCaml: ['#ef7a08', 'ml mli'], Shell: ['#89e051', 'sh bash zsh fish'], PowerShell: ['#012456', 'ps1'], HTML: ['#e34c26', 'html htm'], CSS: ['#663399', 'css'],
  SCSS: ['#c6538c', 'scss sass'], Less: ['#5a7fc4', 'less'], Vue: ['#41b883', 'vue'], Svelte: ['#ff3e00', 'svelte'], Astro: ['#ff5a03', 'astro'], MDX: ['#fcb32c', 'mdx'],
  Markdown: ['#7f8fe0', 'md rst'], 'Jupyter Notebook': ['#da5b0b', 'ipynb'], 'Objective-C': ['#438eff', 'm mm'], Assembly: ['#a0803c', 's asm'], 'Vim Script': ['#199f4b', 'vim'], Lean: ['#7a8cff', 'lean'],
  TeX: ['#5d8a3a', 'tex'], Nix: ['#7e7eff', 'nix'], HCL: ['#844fba', 'tf hcl'], Dockerfile: ['#5a8fae', 'dockerfile'], Makefile: ['#5f9a35', 'mk'], CMake: ['#da3434', 'cmake'], GLSL: ['#5686a5', 'glsl vert frag'],
  SQL: ['#e38c00', 'sql'], Solidity: ['#aa6746', 'sol'], GDScript: ['#478cbf', 'gd'], YAML: ['#cb5a5e', 'yml yaml'], JSON: ['#7b86a8', 'json'], 'Emacs Lisp': ['#c065db', 'el'], Crystal: ['#c9c9d6', 'cr'], Groovy: ['#4298b8', 'groovy gradle']
};
const byExtension = new Map(Object.entries(table).flatMap(([name, [, list]]) => list.split(' ').map(ext => [ext, name])));

export const langColor = name => Object.hasOwn(table, name) ? table[name][0] : null;
/** Language of a path, or null when the extension says nothing. */
export function langOf(path) {
  const file = path.slice(path.lastIndexOf('/') + 1).toLowerCase(), dot = file.lastIndexOf('.');
  if (dot < 0) return { dockerfile: 'Dockerfile', makefile: 'Makefile' }[file] || null;
  return byExtension.get(file.slice(dot + 1)) || null;
}
/** Pick the main language from { name: weight }. Code beats config and prose unless there is no code. */
export function mainLanguage(weights) {
  const soft = new Set(['JSON', 'YAML', 'Markdown']);
  const list = Object.entries(weights).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  return (list.find(([name]) => !soft.has(name)) || list[0])?.[0] || null;
}
