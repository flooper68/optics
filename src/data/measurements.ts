/** Pages about measurements, in reading order. The group is the heading in the catalogue. */
export type Topic = { slug: string; title: string; text: string; group: string };
export const TOPICS: Topic[] = [
  { slug: 'quantities', group: 'Describe the light', title: 'Units and quantities', text: 'Photons, watts and spectra, and why a spectrum per nanometre has its peak elsewhere than one per terahertz.' },
  { slug: 'polarization', group: 'Describe the light', title: 'Polarization', text: 'Four numbers that describe any light, and what two beams do when they meet again.' },
  { slug: 'mueller-matrices', group: 'Describe the light', title: 'Mueller matrices', text: 'Sixteen numbers that describe what a sample does to polarized light, and how to spot impossible ones.' },
  { slug: 'power', group: 'Measure power', title: 'Reflected and transmitted light', text: 'Which orders a lens catches, and how a spectrometer flattens a narrow line.' },
  { slug: 'integrating-spheres', group: 'Measure power', title: 'Integrating spheres', text: 'Collect scattered light from all sides, without letting the sample dim its own lamp.' },
  { slug: 'polarimetry', group: 'Measure polarization', title: 'Polarimetry', text: 'Four readings for four unknowns, the best angles for them, and what a small error in the instrument does.' },
  { slug: 'ellipsometry', group: 'Measure polarization', title: 'Ellipsometry', text: 'Two angles that see a hundredth of a nanometre of oxide.' },
  { slug: 'scatterometry', group: 'Measure polarization', title: 'Scatterometry', text: 'The size of lines that are too small for a light microscope.' },
  { slug: 'interferometry', group: 'Measure time and phase', title: 'Interferometry', text: 'Heights from the phase of fringes, with four or five pictures.' },
  { slug: 'resonances', group: 'Measure time and phase', title: 'Resonators', text: 'The quality of a cavity from the width of its line or from its decay.' },
  { slug: 'emission', group: 'Measure time and phase', title: 'Emission', text: 'Lifetime and yield are two things, and one does not give the other.' },
  { slug: 'near-field', group: 'Measure small places', title: 'Near-field microscopy', text: 'A tapping tip that sees details far below the wavelength.' },
  { slug: 'resolution', group: 'Measure small places', title: 'Resolution', text: 'Fringes, lenses and pixels, and fringes that are not there.' },
  { slug: 'detectors', group: 'From signal to result', title: 'Detectors and noise', text: 'How many photons a good reading needs.' },
  { slug: 'coherence-and-averaging', group: 'From signal to result', title: 'Coherence and averaging', text: 'Why the fringes of a thick plate disappear, and what is left.' },
  { slug: 'inference', group: 'From signal to result', title: 'From readings to a result', text: 'Fits with several answers, and errors that a fit does not report.' },
];
export const topicHref = (slug: string) => `/measurements/${slug}/`;
