/** Docs navigation, in reading order. Every file in src/content/docs must appear here (checked by the build). */
export type DocGroup = { title: string; pages: { id: string; label: string }[] };
export const docs: DocGroup[] = [
  { title: 'Start', pages: [{ id: 'index', label: 'Overview' }, { id: 'choose', label: 'Choose an experiment' }] },
  { title: 'Workbench', pages: [{ id: 'tutorials', label: 'Video tutorials' }, { id: 'workbench', label: 'Use the workbench' }, { id: 'workbench-methods', label: 'How each method works' }] },
  { title: 'Physics', pages: [{ id: 'conventions', label: 'Conventions' }, { id: 'models', label: 'Models and limits' }, { id: 'verification', label: 'How results are verified' }, { id: 'materials', label: 'Materials data' }] },
  { title: 'Use', pages: [{ id: 'documents', label: 'Save, share and import' }] },
  { title: 'Code', pages: [{ id: 'run-locally', label: 'Run it locally' }, { id: 'structure', label: 'Project structure' }] },
];
export const flatDocs = docs.flatMap(g => g.pages);
export const docHref = (id: string) => (id === 'index' ? '/docs/' : `/docs/${id}/`);
