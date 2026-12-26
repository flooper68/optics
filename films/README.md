# Films

The sources of the 49 films on the site: drawing code, scripts, voice recordings and the numbers behind the pictures.

| Folder | Films | How they are made |
| --- | --- | --- |
| `lectures/` | 21 lectures on the experiment pages and 17 on the methods | Drawn frame by frame on a canvas in Chrome |
| `tutorials/` | 10 tutorials and the demo | Pictures of the real app, recorded step by step, with pointer, zoom and labels drawn on top |

The finished films are in `public/lectures/`, `public/docs/methods/`, `public/docs/tutorials/` and `public/docs/demo.mp4`.

## What you need

Chrome, [bun](https://bun.sh), Node 24 and ffmpeg with x265. Then, once:

```bash
bun install                 # in the root of the repository: the font and sharp
cd films && bun install     # drives Chrome
```

## Draw a film

In `lectures/` or `tutorials/`, with the id of a film (`bun plan.ts` lists them with their length):

```bash
node draw.mjs li still out/li.png 1.2@.5 3.1@.9    # moments on one sheet: chapter.sentence@share, or seconds
node draw.mjs li film out/li.mp4 5                 # the whole film, in 5 parts at the same time
bun export.ts li                                   # web film, captions and poster into public/
```

A film of 100 seconds takes about a minute to draw. `export.ts` overwrites the files on the site and needs `out/<id>.mp4`; `TEXT=1 bun export.ts` writes only the captions.

## The files

- `scripts*.ts` (lectures) and `t/*.mjs` (tutorials): what is said, sentence by sentence. In a tutorial, each sentence also has the steps in the app.
- `film-<id>.js`: the pictures of one lecture. `engine.js`, `parts.js`, `mparts.js` and `stage.js` are shared drawing tools.
- A film with a field in space (`SPACE` in `draw.mjs`) uses the 3D view of its page, `src/lib/field3d/`, with the stored calculation in `public/simulations/` and the numbers in `src/data/<id>.json`.
- `plan.ts`: turns the script and the recordings into times. Pictures wait for spoken words, so a new recording moves them along.
- `posters.json`: the second that gives the still picture of each film.
- `data.js`, `pdata.js`, `mdata.js`: calculated fields and curves. `thumbs.js`: pictures of the templates, made by `pictures/thumb.mjs`.

## Voice

The voice is synthetic (ElevenLabs). `voice/raw/` has the recordings as they came, several sentences in one file with a long pause between them. `voice/<id>/times.json` has the time of every word.

`draw.mjs` runs `voice.ts` for every film. It cuts the recordings at the pauses and puts the sentences where the plan wants them, so the sound always fits the pictures.

To change what is said: edit the script and run `bun say.ts` and `bun display.ts`. They write the text for the recording (`say.json`, numbers in words) and the words with their weights (`display.json`). Record each changed text, save it as `voice/raw/<name>.mp3` under its name in `say.json`, and draw the film again. The lectures keep their old recordings when only some sentences change: `display-prev.json` has the sentences as first recorded, `say-new.json` the later ones.

`recordings.json` can name recordings to download. It is in `.gitignore`, because such links are private.

## Pictures of the app

The tutorials need 1,160 pictures of 2880 × 1620, 548 MB in all. In git they are packed as video, `takes/<id>/pictures.mp4` (40 MB). `draw.mjs` unpacks them when they are missing.

To record a tutorial again, start the site (`bun run build && bun run preview`) and run this in `tutorials/`:

```bash
APP=http://localhost:4321 node rec.mjs layers 2    # replaces takes/layers
node pictures.mjs pack layers
```

The demo is recorded in parts: `sh rdemo.sh 2`. A recording follows the names of buttons and panels, so it can stop when the editor has changed.

## Numbers

`lectures/numbers/` has the scripts that calculated the data, with the solvers of this repository. Each writes `data-<name>.json` (not in git); `build.py` then puts them together. The three data files here are the ones the films were drawn with. Some scripts take arguments, which `run.sh` lists. A full run takes long, and later versions of the solvers can give slightly different digits.
