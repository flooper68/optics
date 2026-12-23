/** Small line icons for the editor. 24-unit paths, one stroke weight. */
const PATHS = {
  undo: 'M9 6 4 11l5 5M4 11h10a6 6 0 0 1 0 12h-2', redo: 'M15 6l5 5-5 5M20 11H10a6 6 0 0 0 0 12h2', layers: 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12ZM9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0', eyeOff: 'M4 4l16 16M9.9 5.7A10 10 0 0 1 12 5.5C18 5.5 22 12 22 12a18 18 0 0 1-3.2 3.7M6.2 7.6A17 17 0 0 0 2 12s4 6.500 10 6.500a10 10 0 0 0 4.300-1',
  split: 'M4 5h16v14H4zM12 3v18', ring: 'M3 12a9 6 0 1 0 18 0 9 6 0 1 0-18 0', ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v3', grip: 'M9 6v12M15 6v12', curve: 'M3 20V4M3 20h18M6 15c4 0 4-9 8-9s3 6 7 6', tree: 'M4 5h9M8 12h12M8 19h12M4 5v14h4M4 12h4', search: 'M4.5 10.5a6 6 0 1 0 12 0 6 6 0 1 0-12 0M15 15l5 5',
  first: 'M6 5v14M19 5l-9 7 9 7z', prev: 'M16 5l-9 7 9 7z', next: 'M8 5l9 7-9 7z', pause: 'M8 5v14M16 5v14', last: 'M18 5v14M5 5l9 7-9 7z', table: 'M3 5h18v14H3zM3 10h18M10 10v9', expand: 'M5 14l7-7 7 7M5 20h14', full: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5', unfull: 'M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5', shrink: 'M5 7l7 7 7-7M5 20h14',
  arrow: 'M5 3l14 9-6.5 1.5L9 20z', block: 'M4 7h16v10H4z', ellipse: 'M3 12a9 6 0 1 0 18 0 9 6 0 1 0-18 0', sine: 'M3 12c3-9 6-9 9 0s6 9 9 0', layer: 'M3 9h18v6H3zM3 4h18M3 20h18', light: 'M5 3l12 15M17 11v7h-7M4 21h16', probe: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11.5v1',
  hand: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', zoom: 'M4 10.5a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0M15.5 15.5 21 21M10.5 8v5M8 10.5h5', cell: 'M5 3v18M19 3v18M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3', half: 'M3 12h18M4 12v8h16v-8',
  ball: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M7.5 11A5 5 0 0 1 11 7.5', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
};
export type GlyphName = keyof typeof PATHS;
export const Glyph = ({ name, size = 14, width = 2 }: { name: GlyphName; size?: number; width?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
export const Triangle = () => <svg className="wb-tri" width="8" height="8" viewBox="0 0 8 8" fill="currentColor" aria-hidden="true"><path d="M0 1.5h8L4 7z" /></svg>;
/** The site's mark, as in Mark.astro. */
export const Logo = () => <svg width="18" height="18" viewBox="0 0 32 32" aria-hidden="true"><path fill="#5CC8E8" d="M8 0h16a8 8 0 0 1 8 8v7H0V8a8 8 0 0 1 8-8Z" /><path fill="#0B3346" d="M0 15h32v9a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8Z" /><path fill="#A79BFF" d="M13.4 15h2l5 17h-5.1Z" /><path fill="#7FE3C4" d="M15.4 15h2l8.3 17h-5.3Z" /><path fill="#FFD75E" d="M17.4 15h1.7l11.9 13a8 8 0 0 1-5.3 4Z" /><path fill="#fff" d="M3.1 1.7A8 8 0 0 1 7.2 0L19.1 15h-5.7Z" /></svg>;
