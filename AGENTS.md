# Optics: agent guide

An optics workbench and experiments built around published papers, at
https://optics.flooper.me. [README.md](README.md) says how to run, check and
deploy it.

## How a change is made

`processes/how-we-work.md` in [Brain](#brain) says how a change is planned, checked,
reviewed and merged, and what is special here. Read it before you change anything.

Specifications, process pages and plans belong in Brain, not in this repository.

## Tests

- What CI runs on every change takes at most 10 minutes. Do not raise the limit.
- Slow tests are regression parts. They run only on demand, and never all together:
  `bun run regression` lists them, `bun run regression <part>` runs one. Run only the
  parts that your change can break. Pages, texts and the look of the editor need none.

## Commits

Never credit an AI agent as author or co-author: no `Co-Authored-By` lines and no
"Generated with" lines in commits, pull requests or code. The person who asked for
the work is the author.

## Brain

Plans, research notes and the current state are in the owner's private wiki,
[Brain](https://brain.flooper.me), project `optics`. Read its `index.md` before
you change anything; if you cannot reach Brain, say so.

Publish changes to its pages directly, and leave a draft only when the owner asks for one.
Read the current revision first and save with its revision ID. Publishing there
makes nothing public: a public link, a message or a deployment still needs the
owner's yes.
