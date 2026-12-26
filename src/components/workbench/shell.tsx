/** What every kind of editor has around its work: menus, tabs, a history, and lower panels that can grow. */
import { useEffect, useRef, useState, type PointerEvent as Pointer, type RefObject } from 'react';
import { Menubar as Bar } from 'radix-ui';
import { Glyph, Logo } from './icons';

export type History<T> = { past: T[]; doc: T; future: T[]; merge?: string };
export type Change<T> = { type: 'edit'; doc: T; merge?: string } | { type: 'undo' } | { type: 'redo' } | { type: 'restore'; doc: T };
export function reduce<T>(h: History<T>, a: Change<T>): History<T> {
  if (a.type === 'undo') return h.past.length ? { past: h.past.slice(0, -1), doc: h.past.at(-1)!, future: [h.doc, ...h.future] } : h;
  if (a.type === 'redo') return h.future.length ? { past: [...h.past, h.doc], doc: h.future[0], future: h.future.slice(1) } : h;
  if (a.type === 'restore') return { past: [], doc: a.doc, future: [] };
  // A drag, a held key or a run of the playhead is one step in the history.
  if (a.merge && a.merge === h.merge) return { ...h, doc: a.doc, future: [] };
  return { past: [...h.past.slice(-99), h.doc], doc: a.doc, future: [], merge: a.merge };
}
/** One structure on its way from a page to the workbench, and the kind of structure that was open there last. */
export const HANDOVER = 'optics-workbench-open', KIND = 'optics-workbench-kind', SPACE_STORE = 'optics-workbench-space-1';
/** Opens a structure in the workbench on its own page. */
export const handTo = (what: object) => { try { sessionStorage.setItem(HANDOVER, JSON.stringify(what)); } catch { return false; } location.href = '/workbench/'; return true; };
export const NO_STORE = 'This browser blocks storage, so the structure cannot be passed on. Save it as a file and open that in the workbench.';

export type Item = { label: string; keys?: string; run?: () => void; href?: string; disabled?: boolean; /** Shows a tick; the item then switches something on and off. */ on?: boolean; line?: boolean; theme?: boolean };
export const Menus = ({ menus }: { menus: [string, Item[]][] }) => <Bar.Root className="wb-menus" aria-label="Menus">{menus.map(([name, items]) => <Bar.Menu key={name}><Bar.Trigger className="wb-mb">{name}</Bar.Trigger><Bar.Portal><Bar.Content className="wb-theme wb-menu" align="start" collisionPadding={8}>{items.map(i => {
  const text = <><span className="wb-check">{i.on && '✓'}</span><span>{i.label}</span>{i.keys && <kbd>{i.keys}</kbd>}</>, rule = i.line && <Bar.Separator />;
  return <div key={i.label} role="none">{rule}{i.href ? <Bar.Item asChild><a href={i.href}>{text}</a></Bar.Item> : i.on !== undefined ? <Bar.CheckboxItem checked={i.on} disabled={i.disabled} onSelect={i.run}>{text}</Bar.CheckboxItem> : <Bar.Item disabled={i.disabled} onSelect={i.run} data-theme-toggle={i.theme ? '' : undefined}>{text}</Bar.Item>}</div>; })}</Bar.Content></Bar.Portal></Bar.Menu>)}</Bar.Root>;
export const Tabs = <T extends string>({ label, value, tabs, onChange, className }: { label: string; value: T; tabs: { id: T; name: string }[]; onChange: (v: T) => void; className: string }) => <div role="tablist" aria-label={label} className={`${className}s`}>{tabs.map((t, i) => <button key={t.id} type="button" role="tab" className={className} aria-selected={t.id === value} tabIndex={t.id === value ? 0 : -1} onClick={() => onChange(t.id)}
  onKeyDown={e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = (i + d + tabs.length) % tabs.length; onChange(tabs[n].id); (e.currentTarget.parentElement!.children[n] as HTMLElement).focus(); }}>{t.name}</button>)}</div>;
export const helpMenu = (): [string, Item[]] => ['Help', [{ label: 'What each method does', href: '/workbench/about/#wbp-methods' }, { label: 'Conventions', href: '/workbench/about/#wbp-conventions' }, { label: 'How the solvers were checked', href: '/workbench/about/#wbp-checks' }, { label: 'Limits', href: '/workbench/about/#wbp-limits' }, { label: 'References', href: '/references/', line: true }, { label: 'Video tutorials', href: '/docs/tutorials/' }, { label: 'Editor guide', href: '/docs/workbench/' }, { label: 'Methods in detail', href: '/methods/' }, { label: 'How precise is a result?', href: '/methods/precision/' }, { label: 'All documentation', href: '/docs/' }]];

/** The way out of the workbench, which has no other navigation. */
export const Home = () => <a className="wb-home" href="/" title="Leave the workbench. Your structure stays in this browser."><Glyph name="back" /><Logo /><span>Home</span></a>;

/** The examples of the page around the editor. */
export const ExamplePick = ({ value, examples, onChange }: { value: string; examples: { id: string; title: string }[]; onChange: (id: string) => void }) => <label className="wb-of wb-example">Example <select value={value} onChange={e => onChange(e.target.value)}>{!value && <option value="">Your own</option>}{examples.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>;

/** Brings the editor into view when the reader asks for the picture alone. A page that opens this way stays where the reader is. The button that changed the view is gone by then, so the editor itself takes the keyboard. */
export function useFocusScroll(root: RefObject<HTMLDivElement | null>, focus: boolean, inPage: boolean) {
  const before = useRef(focus);
  useEffect(() => { if (focus === before.current) return; before.current = focus; if (document.activeElement === document.body) root.current?.focus({ preventScroll: true }); if (focus && inPage) root.current?.scrollIntoView({ block: 'nearest' }); }, [root, focus, inPage]);
}

/** Height of the lower panels, and the bar that changes it. */
export function useBottom(usual: number, root: RefObject<HTMLDivElement | null>) {
  const [bottom, setBottom] = useState(usual), sizing = useRef<{ y: number; h: number } | null>(null), tallest = () => Math.max(usual, Math.min(root.current?.clientHeight ?? 900, window.innerHeight) - 330), resizeTo = (h: number) => setBottom(Math.round(Math.max(180, Math.min(tallest(), h))));
  const end = () => { sizing.current = null; }, grip = <div className="wb-grip" role="separator" aria-orientation="horizontal" aria-label="Height of the lower panels" aria-valuemin={180} aria-valuemax={1200} aria-valuenow={bottom} tabIndex={0} onDoubleClick={() => setBottom(usual)} onKeyDown={e => { const d = e.key === 'ArrowUp' ? 20 : e.key === 'ArrowDown' ? -20 : 0; if (d) { e.preventDefault(); resizeTo(bottom + d); } }}
    onPointerDown={(e: Pointer<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); sizing.current = { y: e.clientY, h: bottom }; }} onPointerMove={(e: Pointer<HTMLDivElement>) => { const g = sizing.current; if (g) resizeTo(g.h + g.y - e.clientY); }} onPointerUp={end} onPointerCancel={end} />;
  return { bottom, setBottom, tallest, resizeTo, grip };
}
