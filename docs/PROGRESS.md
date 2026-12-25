# Progress

Working notes for whoever picks this up next. Newest state wins; delete stale lines.

## Audit of v0.1.0

What was good and is kept: the art direction, the `box(x, y, w, h, colour)` brush, aggregate-before-render
data model, zero dependencies, single-file offline export, careful privacy defaults.

| Finding | Effect | Plan |
| --- | --- | --- |
| Renderer only emits SVG strings | No live animation beyond CSS, no GIF, PNG needs a browser | Pixel buffer renderer that runs in Node and the browser |
| Whole SVG is rebuilt with `innerHTML` for every playback tick | Jank on phones, train position hacks | Cached tower sprites on canvas |
| Windows are indexed from the roof | Lights jump around while a tower grows | Index floors from the ground |
| Skyline is fixed at 600 px and ten areas | Wide screens show letterboxed art | Layout computed for any size |
| Building colour depends on rank only | Colour carries no information | Language colour, falling back to a name hash |
| `--format=@%ct` drops time zones | Night Owl style insights would be wrong | Log format v2 with offset, v1 still parsed |
| Build inlines modules by deleting `export` | Breaks as soon as two modules share a name | Small module linker |
| History needs a local clone | Nobody can try it from a link | GitHub client in the browser |

## GitHub API facts (checked 2026-12-26)

- Anonymous REST: 60 requests per hour per IP. Commit search: separate bucket, 10 per minute.
- `search/commits` `total_count` is inflated by forks (`author:gaearon` reports 1.1M). Always scope with `user:` and never print it as a fact.
- With a token, commit search returns **private** repositories. Always send `is:public` and filter on `repository.private`.
- `stats/contributors` gives weekly history for up to 500 contributors in one request. First call often returns 202.
- `stats/punch_card` is sampled for very large repositories.
- Renames redirect: `facebook/react` is now `react/react`.

## Checklist

- [x] Phase 1: audit, tests, API probes, roadmap
- [ ] Phase 2: input, GitHub client, cache, rate limits, share URLs
- [ ] Phase 3: pixel engine, themes, weather, day and night, camera
- [ ] Phase 4: compare, evolution, GIF and video, landmarks, personality, cards, Easter eggs
- [ ] Phase 5: README SVG, Action, one-click install
- [ ] Phase 6: website
- [ ] Phase 7: security, accessibility, performance
- [ ] Phase 8: unit, integration, browser tests
- [ ] Phase 9: public repository
- [ ] Phase 10: deployment
- [ ] Phase 11: launch posts
- [ ] Phase 12: handover
