// Text that people copy into their own repositories. Kept in one place so the site, the CLI and the tests agree.
export const PROJECT = 'rajithdev/git-after-dark';
export const SITE = 'https://rajithdev.github.io/git-after-dark/';

/** Workflow file that redraws the city every night and commits it. All values are validated names, never raw input. */
export function workflow({ target, theme = 'twilight', width = 600, height = 224, transparent = false, labels = false, by = '', out = 'git-after-dark.svg' }) {
  const options = [`target: ${target}`, `theme: ${theme}`, `output: ${out}`];
  if (width !== 600) options.push(`width: ${width}`);
  if (height !== 224) options.push(`height: ${height}`);
  if (transparent) options.push('transparent: true');
  if (labels) options.push('labels: true');
  if (by) options.push(`by: ${by}`);
  return `name: Git After Dark
on:
  schedule:
    - cron: "17 3 * * *"
  workflow_dispatch:
  push:
    paths: [.github/workflows/git-after-dark.yml]
permissions:
  contents: write
jobs:
  city:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: ${PROJECT}@v1
        with:
${options.map(line => '          ' + line).join('\n')}
`;
}
export function cityURL(target, { theme, by, site = SITE } = {}) {
  const query = ['c=' + target.split('/').map(encodeURIComponent).join('/')];
  if (theme && theme !== 'midnight-tokyo') query.push('theme=' + theme);
  if (by) query.push('by=' + by);
  return site + '?' + query.join('&');
}
export const markdown = (target, { theme, file = 'git-after-dark.svg' } = {}) => `[![${target} as a pixel-art city](${file})](${cityURL(target, { theme })})`;
/** GitHub's own "new file" page, filled in. The person still reviews and commits it. */
export const installURL = (repo, text) => `https://github.com/${repo}/new/HEAD?filename=.github/workflows/git-after-dark.yml&value=${encodeURIComponent(text)}`;
