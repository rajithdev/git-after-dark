# Architecture

Git After Dark is a set of native ES modules without a build step and without runtime dependencies. The same files run in the browser, in the command line and in the GitHub Action.

```
 a source                      a dataset                     a picture
┌───────────────────┐        ┌──────────────┐        ┌──────────────────────┐
│ github.js   (API) │        │ plain JSON   │        │ city.js              │
│ local.js    (git) │ ─────► │ names, days, │ ─────► │ layout and drawing   │
│ history.js  (log) │        │ notes        │        │ into a pixel buffer  │
└───────────────────┘        └──────┬───────┘        └──────────┬───────────┘
                                    │                           │
                             insights.js            canvas · svg.js · gif.js
                         landmarks, characters      png.js · card.js · timelapse.js
```

## Datasets

Everything after the first step works on one JSON shape:

```js
{
  name: 'react/react', kind: 'repo', by: 'folders',
  names: ['packages/', 'src/'],               // one building each
  rows: [[20453, 4, [[0, 3, 120, 8]]]],       // day, commits, [building, commits, added, removed]
  total: 21887, asOf: 20812, complete: true,
  notes: ['Merge commits are left out …']     // what the reader should know
}
```

Days count from 1970-01-01 in UTC. A commit counts once per building it touches, so buildings can add up to more than the total.

Honesty is encoded in the data. `sampled` means `total` is unknown and nothing may be presented as a total. `step: 7` marks weekly data, which cannot support a daily streak. `still: true` means exact totals without a timeline. `insights.js` returns `null` when a question cannot be answered.

## Reading GitHub

| Need | Endpoint | Detail |
| --- | --- | --- |
| Total and first commit | `/commits?per_page=100` | The last page number gives an exact count in two requests |
| History by contributor | `/stats/contributors` | Weekly, up to 500 people. GitHub answers 202 while it counts |
| Folders | `/git/trees`, `/commits?path=` | Exact totals. A full timeline only for small repositories |
| Working hours | `/stats/punch_card` | In each author's own time zone |
| A person, without token | `/search/commits` | Always limited to `user:` and `is:public`. Beyond 900 commits, seven equal windows are sampled |
| A person, with token | GraphQL `contributionsCollection` | Complete, in 90-day windows |

Commit search reports inflated totals because it counts forks, so `total_count` is used to plan requests and never shown.

The site looks for data in three places: snapshots in `web/gallery/`, the browser's own storage, then GitHub.

## Drawing

`pixels.js` has a `Surface`: a `Uint32Array` with a `box` brush, `tint` for transparency and `blit`. `City` lays out buildings and landmarks once, caches everything that does not move, and composes a frame from about a dozen layers. A frame takes a few milliseconds. The canvas shows whole device pixels per art pixel, so edges stay sharp.

Nothing in the drawing code reads the clock or uses random numbers. Variation comes from hashes of names and positions, so a city looks the same for everyone.

**SVG** is traced from the same buffer into rectangles, one path per colour. Moving parts are separate groups with CSS animations. GitHub serves README images with a policy that allows inline styles and nothing else, so there are no fonts, images, scripts or links inside, and motion respects the reader's reduced-motion setting.

**GIF** frames share a palette of 255 colours and store only what changed.

**Offline pages** come from `link.js`, a very small module linker. Browsers refuse module imports from `file://`, so the page has to be one file.

## The website

`web/` is served as the site root with `src/` next to it. `stage.js` owns the camera and the frame loop, `store.js` finds data, `files.js` writes downloads and `app.js` holds the interface. The loop runs at 30 frames a second, slows down on weak devices, and stops when the city is off screen, the tab is hidden or the reader prefers reduced motion.

## The Action

`action.yml` runs `action/index.mjs` directly. For a repository it makes a bare clone without file contents, which gives complete folder history quickly. For a person it uses GraphQL with the workflow's own token. It commits only when the picture changed, and its own commits are never counted.

## Tests

| Command | Covers |
| --- | --- |
| `npm test` | Parsers, layout, renderers (PNG and GIF are decoded again), GitHub client against a fake API, Action inputs, site structure |
| `npm run test:browser` | The site in Chromium, Firefox, WebKit, Android and iPhone sizes; accessibility with axe; exports; the README picture under GitHub's content policy |
| `npm run test:live` | The real GitHub API |
