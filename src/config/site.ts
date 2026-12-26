type NavItem = { label: string; href: string; wide: boolean; /** Path prefix that marks the item as current, when it is not `href`. */ match?: string };
const nav: NavItem[] = [
  { label: 'Experiments', href: '/#experiments', match: '/experiments/', wide: false },
  { label: 'Workbench', href: '/workbench/', wide: false },
  { label: 'Measurements', href: '/measurements/', match: '/measurements/', wide: true },
  { label: 'Methods', href: '/methods/', match: '/methods/', wide: true },
  { label: 'References', href: '/references/', wide: true },
  { label: 'Docs', href: '/docs/', wide: false },
];
export const SITE = {
  name: 'Optics',
  tagline: 'optics experiments that compute in the browser',
  description: 'Thirty-three experiments, almost all with light. All but one compute in the browser. Seventeen repeat a published paper: mirrors, a butterfly wing, a crystal of silicon rods, trapped light, a flat lens, a laser and a solar cell.',
  shareAlt: 'Optics: the computed electric field of a light beam crossing a diffraction grating',
  repo: 'https://github.com/flooper68/optics',
  licence: 'MIT licence. Optical data are separately licensed.',
  nav,
  related: [{ label: 'Robots Hub', href: 'https://robots.flooper.me/' }],
};
