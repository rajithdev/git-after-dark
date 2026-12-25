# Git After Dark

Watch a Git repository grow into a pixel-art skyline. Rewind to the first commit, follow the busiest folders and save a city for your README.

![A sample project with ten illuminated towers along a waterfront at dusk](examples/skyline.svg)

The image above uses fictional history from **pixel-forge**. Each foreground tower is a directory or file. The train, moon and distant buildings are scenery.

## Try it in 30 seconds

Run these commands from the extracted project directory with Node.js 18+ and Git. There are no dependencies to install.

```sh
node bin/after-dark.mjs --demo
```

Open **git-after-dark.html** in a browser and press **Play**. Click a building to see commits and line changes, or turn on **Labels** to see how the buildings map to the code. Use **Load repo** to import another history locally.

## Draw your project

```sh
node bin/after-dark.mjs /path/to/your/repo -o city.html
node bin/after-dark.mjs /path/to/your/repo --theme Aurora -o skyline.svg
```

The HTML viewer works offline. The SVG is a standalone image with an animated train and stars in viewers that support CSS animation. Motion stops when the viewer requests reduced motion. For a still image, choose **Export → PNG image** in the HTML viewer.

To add a city to a GitHub README, copy the SVG beside the README and insert this line.

```md
![Project activity skyline](skyline.svg)
```

Regenerate the image with `--force` when you want to refresh it. The image is a snapshot of the history at generation time.

## Controls and CLI options

| Option | Effect |
| --- | --- |
| `[path]` | Local Git working tree. Defaults to the current directory. |
| `-o file.html` or `-o file.svg` | Choose the output path and format. Default is `git-after-dark.html`. |
| `--depth 1`, `2` or `3` | Group by up to this many directory levels. Root files share `/`. |
| `--files` | Give individual file paths their own buildings. |
| `--labels` | Show names on the buildings. Long names are shortened in the image. |
| `--theme Twilight` | Also accepts `Aurora` and `Ember`. |
| `--name "Night Shift"` | Override the repository title. |
| `--demo` | Generate a deterministic one-year example without reading Git. |
| `--force` | Overwrite the selected output if it exists. |

Automatic grouping picks the shallowest of the first three directory depths that yields at least five groups. Smaller repositories fall back to individual files. If you have a single day of activity, playback is disabled and the building details and exports still work.

## How to read the skyline

- **Height** grows with cumulative commits on a power scale. The tallest building in the full history sets the scale throughout playback.
- **Window lights** reflect the share of activity in the trailing 30 UTC days. The renderer uses a fixed pattern per building and caps brightness. A few windows stay on even in inactive areas.
- **Timeline bars** count repository commits in equal time intervals. A commit touching three files under one directory counts once for that directory. A commit can touch several buildings.
- **Coverage** includes up to ten areas ranked by total commit count for the full history. Their positions stay fixed. A building appears on its first active day. The header includes commits outside the top ten.
- **History** follows non-merge commits reachable from HEAD, grouped by UTC committer date. Renames count as a deletion and an addition. Binary changes count as touches with zero line totals. Only locally available commits are visible in shallow clones.

## Privacy and large histories

The CLI reads Git metadata locally. No account, API key, server or analytics is involved. Keep raw log files private. They contain file paths, timestamps and line counts. Generated HTML includes the report title, selected paths and daily aggregates. Review these before sharing. For a private project, export SVG or PNG with **Labels** off and **Include repo & date** unchecked.

The CLI and browser importer accept up to 64 MiB of log data. To explore just the latest 5,000 non-merge commits, run the following in the target repository with Bash or zsh. Pick a fresh output filename, then select that file in **Load repo**.

```sh
git log -n 5000 --no-merges --no-renames --format=@%ct --numstat -z --no-ext-diff --no-textconv --no-color > ~/after-dark-sample.log
```

## Development

```sh
node --test
node bin/after-dark.mjs --demo -o examples/skyline.svg --force
```

The shared parser lives in `src/history.js`, the SVG renderer in `src/skyline.js`, and the interactive controls in `viewer/`. The builder inlines the scripts, styles and aggregate data into one file. The test suite creates a temporary Git repository and checks the generated viewer with a small DOM stub. For manual checks, open the demo on desktop and mobile, play the timeline, inspect a tower, change theme and download both formats.
