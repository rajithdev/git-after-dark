# Contributing

Thanks for helping the city grow. Small pull requests are welcome without asking first. For anything that changes how data is read or shown, please open an issue so we can agree on it before you spend an evening on it.

## Set up

You need Node.js 18 or newer and Git.

```sh
git clone https://github.com/rajithdev/git-after-dark.git
cd git-after-dark
npm start                # the site, http://localhost:4173
npm test                 # unit and integration tests, a few seconds
```

There is no build step. Edit a file, reload the page.

Browser tests need Playwright, which is the only development dependency besides axe:

```sh
npm install
npx playwright install chromium firefox webkit
npm run test:browser -- --project=chromium
```

`npm run test:live` checks the GitHub client against the real API. It needs `GITHUB_TOKEN` and only reads public data.

## Good places to start

**A theme.** Add an entry to `definitions` in `src/themes.js`: a night palette of eleven colours and a few switches for weather and backdrop. It shows up on the site, in the command line and in the Action by itself. Add its id to the `theme` description in `action.yml`; a test reminds you.

**A tower shape.** `src/towers.js` holds the building types. A tower is drawn with `box(x, y, width, height, colour)`. It has to look right between 16 and 230 pixels tall, because it grows while the timeline plays.

**A landmark.** `src/landmarks.js`. Landmarks are earned from facts that are always true, so `need` may only read real totals.

After changing how something looks, run `npm run examples` to redraw the committed pictures and include before and after images in the pull request.

## Ground rules

1. **Never invent a number.** If data is missing or sampled, add a sentence to `notes` and leave the value `null`.
2. **Same input, same pixels.** Drawing code may not use `Math.random` or the clock. Use `src/random.js`. A test enforces this.
3. **No runtime dependencies**, and nothing that costs money to host.
4. **Treat every name as hostile.** On the page, build elements from text with `el()`, never from HTML strings. In SVG, use `escape()`.
5. **Scenery stays scenery.** If something looks like data, it has to be data.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the pieces fit together.

By contributing you agree that your work is released under the MIT licence, and to follow the [code of conduct](CODE_OF_CONDUCT.md).
