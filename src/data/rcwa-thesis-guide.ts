import { opticsResearch } from './optics-research';
/** Cited places in the thesis. PDF pages were verified against the original 92-page university PDF;
 * printed page numbers are six lower. Links go to the reference entry, which lists the PDF pages. */
const thesisEntry = '/references/#ref-ciompa-2018-thesis';
export const thesisGuide = {
  rcwa: { label: 'Thesis §3.1 · RCWA formulation, p. 33', page: 39, url: thesisEntry },
  isotropic: { label: 'Thesis §3.3 · isotropic periodic media, p. 38', page: 44, url: thesisEntry },
  fourier: { label: 'Thesis · Fourier convergence, p. 41', page: 47, url: thesisEntry },
  powers: { label: 'Thesis · diffraction efficiencies, p. 43', page: 49, url: thesisEntry },
  overview: { label: 'Thesis ch. 4 · incoherent propagation', page: 50, url: thesisEntry },
  coherence: { label: 'Thesis §4.3 · coherence matrices, p. 49', page: 55, url: thesisEntry },
  partialWaves: { label: 'Thesis §4.3.2 · partial-wave sums, pp. 50–51', page: 56, url: thesisEntry },
  periodic: { label: 'Thesis §4.3.3 · periodic layers, pp. 51–54', page: 57, url: thesisEntry },
  convergence: { label: 'Thesis §4.3.4 · evanescent modes, p. 54', page: 60, url: thesisEntry },
  structure: { label: 'Thesis §4.5 · numerical models, p. 56', page: 62, url: thesisEntry },
  averaging: { label: 'Thesis §4.5.2 · thickness averaging, p. 58', page: 64, url: thesisEntry },
};
export const thesisPageHref = (page: number) => `${opticsResearch.thesis.pdfUrl}#page=${page}`;
