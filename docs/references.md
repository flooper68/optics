# References

Every work the site uses has one record in `src/data/sources/`. Pages cite records by id,
and `/references/` lists all of them with the pages that use them.

| Piece | Where | Purpose |
| --- | --- | --- |
| Records | `src/data/sources/{optics,experiments}.ts`, reading notes in `src/data/optics-atlas.ts`, merged in `index.ts` | One checked record per work. |
| Topics | `src/data/sources/topics.ts` | Each record is in exactly one topic. |
| `<Cite id locator? narrative?>` | `src/components/Cite.astro` | Author–year link beside a claim. |
| `<References cited further>` | `src/components/References.astro` | The page's own list. `further` needs a note per entry. |
| `<EntryLink id>` | `src/components/EntryLink.astro` | Link from a page's list to the shared entry. |
| Usage | `src/lib/source-usage.ts` | Reads each page and everything it imports, and finds the sources it uses. |
| Checks | `scripts/check-references.ts`, `scripts/check-links.ts` | Both run in `bun run build`. |

## Fields of a record

- `id`: lowercase with hyphens. It is also the anchor, `#ref-<id>`, so do not rename it.
- `authors`: as printed, complete. `citeAs` shortens an organisation in the text.
- `title`: the original title. `year`: omit only with `undated: true`.
- `venue`; `edition` for books.
- `doi` without a prefix, and `url`. Without any online record, give `noLink` with the reason.
- `openUrl`: a lawful open copy, if there is one. `aliases`: other addresses of the same work.
- `access`, `reading` and `checked`: whether it is open, what was read and when.

`reading` is literal: "Full text", "Publisher abstract", "Crossref record only". A record
that was only looked up can support a title or a date, not a summary of the content.

## What the checks do not do

They check structure. Whether a source supports a claim is checked by reading it. A link
that opens proves nothing about the claim.
