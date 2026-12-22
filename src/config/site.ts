type NavItem = { label: string; href: string; wide: boolean; /** Path prefix that marks the item as current, when it is not `href`. */ match?: string };
const nav: NavItem[] = [
  { label: 'Experiments', href: '/#experiments', match: '/experiments/', wide: false },
  { label: 'Methods', href: '/methods/', wide: true },
  { label: 'References', href: '/references/', wide: false },
  { label: 'Docs', href: '/docs/', wide: false },
];
export const SITE = {
  name: 'Optics',
  tagline: 'optics experiments that compute in the browser',
  description: 'Thirteen optics experiments that compute in the browser: interfaces, thin films, materials, Bragg mirrors, cavities and diffraction gratings.',
  shareAlt: 'Optics: the computed electric field around a diffraction grating, with its reflected and transmitted orders',
  repo: 'https://github.com/flooper68/optics',
  licence: 'MIT licence. Optical data are separately licensed.',
  nav,
  related: [{ label: 'Robots Hub', href: 'https://robots.flooper.me/' }],
};
