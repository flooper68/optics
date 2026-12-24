import { readdirSync } from 'node:fs';
export const ORDER = ['first-result', 'draw', 'materials', 'compare', 'trust', 'sweeps', 'layers', 'build-3d', 'fields', "devices", "demo"];
const have = readdirSync(`${import.meta.dir}/t`); export const LECTURES: any[] = [];
for (const id of ORDER) if (have.includes(`${id}.mjs`)) { const t = (await import(`./t/${id}.mjs`)).default; LECTURES.push({ id, credit: "Try it yourself in the workbench", label: id === "demo" ? "DEMO" : `TUTORIAL ${ORDER.indexOf(id) + 1}`, ...t, chapters: t.chapters.map((c: any) => ({ title: c.title, beats: c.beats.map(([say, , extra]: any) => [say, '', extra]) })) }); }
