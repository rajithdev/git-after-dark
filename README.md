<div align="center">

# Git After Dark

**You've spent years building software. Now see the city you've built.**

[![react/react drawn as a pixel-art city at night](docs/images/react.svg)](https://rajithdev.github.io/git-after-dark/?c=react/react)

[**Open the live site**](https://rajithdev.github.io/git-after-dark/) · [Add it to your README](#add-a-city-to-your-readme) · [Use it offline](#command-line) · [How it works](docs/ARCHITECTURE.md)

[![Tests](https://github.com/rajithdev/git-after-dark/actions/workflows/test.yml/badge.svg)](https://github.com/rajithdev/git-after-dark/actions/workflows/test.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-b79aff)](LICENSE)

</div>

Paste a public repository or a username. Git After Dark reads its history and builds a pixel-art city from it: folders, contributors or repositories become towers, commits make them taller, and recent work turns the lights on.

It runs in your browser. There is no account, no server and nothing to install.

## Watch a repository grow

Thirteen years of React, folder by folder. Play the timeline on the site and save it as a GIF or a video. ([Which views have one?](#limits-worth-knowing))

![Thirteen years of react/react, growing from its first commit into a full skyline](docs/images/react-history.gif)

## Reading the skyline

| You see | It means |
| --- | --- |
| Height | Number of commits. The tallest building sets the scale. |
| Lit windows | Activity in the last 30 days. |
| Colour | Main language, based on GitHub's language colours. Contributors get a colour from their name. |
| Clock tower, station, Kilo Tower, airport, space station | 100, 500, 1,000, 5,000 and 10,000 commits. |
| Lighthouse, Ferris wheel, fireworks | A 14-day streak, 10 contributors, the week of a repository's anniversary. |
| Traffic, distant towers, moon, weather | Scenery. They carry no data. |

The numbers are real. When GitHub only gives part of a history, the page says which part is missing instead of guessing. [What can be missing](#limits-worth-knowing) is listed below.

## Add a city to your README

[![sindresorhus drawn as a pixel-art city under an aurora](docs/images/sindresorhus.svg)](https://rajithdev.github.io/git-after-dark/?c=sindresorhus&theme=aurora)

This picture is an animated SVG. The easiest way to get yours is the [README section of the site](https://rajithdev.github.io/git-after-dark/#readme), which fills in everything below for you.

**1.** Create `.github/workflows/git-after-dark.yml` in your profile repository (`you/you`) or any other repository:

```yaml
name: Git After Dark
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
      - uses: rajithdev/git-after-dark@v1
        with:
          target: your-username
          theme: midnight-tokyo
```

**2.** Paste this into `README.md`:

```md
[![My GitHub history as a pixel-art city](git-after-dark.svg)](https://rajithdev.github.io/git-after-dark/?c=your-username)
```

The workflow draws the city once a night and commits the file only when it changed. The image is stored in your own repository, so it does not depend on a service staying online.

<details>
<summary><b>All options</b></summary>

| Input | Default | |
| --- | --- | --- |
| `target` | this repository | A username, or `owner/repo` |
| `theme` | `twilight` | `midnight-tokyo`, `cyberpunk`, `aurora`, `sunset`, `winter`, `monochrome`, `retro`, `ember` |
| `output` | `git-after-dark.svg` | Also `.gif` (growing over time) or `.png` |
| `width`, `height` | `600`, `224` | In art pixels |
| `by` | `folders` | Or `contributors`, for repositories |
| `buildings` | `10` | 3 to 24 |
| `transparent` | `false` | Leaves out sky and water |
| `labels` | `false` | Names above the buildings |
| `caption` | `true` | Name and number of commits |
| `hour` | `0` | Time of day, 0 to 23 |
| `weather` | `auto` | `clear`, `rain` or `snow` |
| `commit` | `true` | Set to `false` to handle the file yourself |
| `token` | `github.token` | Used for reading public data |

Outputs: `file` and `changed`.

GitHub pauses scheduled workflows in public repositories after 60 days without activity. If your city stops updating, open the Actions tab and switch the workflow back on.

</details>

A transparent city sits on light and dark pages alike:

![A cyberpunk skyline with a transparent background](docs/images/transparent.svg)

## Nine themes

![The same fictional sample project in nine themes](docs/images/themes.png)

Each one works at any time of day, with rain, snow or clear skies.

## Command line

For private code, for complete folder history, or for working on a train. Needs Node.js 18 or newer and Git. It has no dependencies.

```sh
npx github:rajithdev/git-after-dark path/to/repo                  # interactive page, one offline file
npx github:rajithdev/git-after-dark path/to/repo -o skyline.svg   # animated picture
npx github:rajithdev/git-after-dark facebook/react -o react.gif   # a public repository, growing over time
npx github:rajithdev/git-after-dark path/to/repo --stats          # numbers only
```

`--help` lists the rest: themes, sizes, labels, social cards, transparent PNGs.

Reading a local repository makes no network requests. The page it writes cannot make any either.

## Also in the city

- **Compare** two repositories or two people on one height scale: [Vue and Svelte](https://rajithdev.github.io/git-after-dark/?c=vuejs/core&vs=sveltejs/svelte).
- **Characters** such as Night Owl, Weekend Warrior or Sleeping City. Each comes with the number that earned it.
- **Social cards** for LinkedIn, X, Reddit and stories.
- **Links** that keep the theme, weather and time of day.
- A few things we would rather not list. Try the moon.

## Limits worth knowing

- Without a token, GitHub allows 60 API requests an hour from one network. A new city uses between about 5 and 35. Popular repositories come from ready-made snapshots, and cities you have opened are kept in your browser for six hours. You can add your own token on the site; it stays in the tab's memory.
- In the browser, a person's city covers commits in **their own** public repositories. Above 900 commits it is an even sample across the years, and is labelled as a sample. The GitHub Action reads the full contribution calendar instead.
- In the browser, large repositories show exact folder totals but no folder timeline. The contributor view has a timeline. The command line has both.
- GitHub lists at most 500 contributors per repository, and leaves merge commits out of its statistics.
- Commit count is not a measure of effort or quality. It is a nice way to grow a city.

## Privacy

The site has no analytics, cookies or backend. Apart from loading the page itself, your browser talks only to `api.github.com`. History files you open are read on your device and never stored. The Action refuses to draw a private repository anywhere except inside that repository.

## Contributing

This repository, redrawn every night by its own Action:

![git-after-dark drawn as a small pixel-art city](docs/images/self.svg)

New themes, tower shapes and landmarks are good places to start, and none of them need a build step. See [CONTRIBUTING.md](CONTRIBUTING.md) and the [good first issues](https://github.com/rajithdev/git-after-dark/labels/good%20first%20issue). Plans live in [ROADMAP.md](ROADMAP.md).

```sh
git clone https://github.com/rajithdev/git-after-dark.git
cd git-after-dark
npm start   # http://localhost:4173
npm test
```

## Thanks to

[Gource](https://github.com/acaudwell/Gource), [snk](https://github.com/Platane/snk), [github-profile-3d-contrib](https://github.com/yoshi389111/github-profile-3d-contrib), [gh-skyline](https://github.com/github/gh-skyline), [git-city](https://github.com/srizzon/git-city) and [Gitropolis](https://github.com/Fengzdadi/gitropolis) all turn Git history into something worth looking at. If you like this one, look at those too.

The typefaces on the site are [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) and [Geist](https://github.com/vercel/geist-font), both under the SIL Open Font License.

[MIT](LICENSE) © Rajith Raja
