import type { Source } from '../../lib/references';

/** Optics experiment, method and research sources. Reading scopes are literal; see processes/references.md in Brain. */
export const opticsSources: Source[] = [
  // Thesis and co-authored paper
  {
    id: 'ciompa-2018-thesis', authors: ['Přemysl Ciompa'],
    title: 'Modeling of passive and active optical periodic structures', kind: 'thesis', year: 2018,
    venue: 'Master’s thesis, VŠB – Technical University of Ostrava; supervisor Kamil Postava', url: 'https://hdl.handle.net/10084/130286', access: 'open',
    openUrl: 'https://flooper.me/research/ciompa-2018-optical-periodic-structures-thesis.pdf',
    reading: 'University PDF: introduction and objectives (§1–1.1), §3.4 and §4.2 passages, chapter 4 section list and bibliography', checked: '2026-09-13',
  },
  {
    id: 'postava-2024-incoherent-periodic', authors: ['K. Postava', 'P. Ciompa', 'T. Kohut', 'M. Drong', 'R. Ješko', 'H. Jaffrès', 'T. Fördös', 'L. Kotačka', 'H.-J. Drouhin'],
    citeAs: 'Postava et al.',
    title: 'Incoherent phenomena in anisotropic periodic structures: from modeling to experimental demonstration', kind: 'article', year: 2024,
    venue: 'Optics Express 32(16), 27822–27834', doi: '10.1364/OE.499025', url: 'https://doi.org/10.1364/OE.499025', access: 'open',
    reading: 'Publisher full-text HTML: §1 introduction and review of incoherent methods, §2.3 incoherent propagation including symmetric orders, §3.1 evanescent-mode elimination, reference list', checked: '2026-09-13',
  },

  // Colour on the landing page
  {
    id: 'wyman-2013-colour-matching', authors: ['Chris Wyman', 'Peter-Pike Sloan', 'Peter Shirley'],
    title: 'Simple Analytic Approximations to the CIE XYZ Color Matching Functions', kind: 'article', year: 2013,
    venue: 'Journal of Computer Graphics Techniques 2(2)', url: 'https://jcgt.org/published/0002/02/01/', openUrl: 'https://jcgt.org/published/0002/02/01/paper.pdf', access: 'open',
    reading: 'Publisher PDF: abstract, introduction and the coefficients of the multi-lobe fit', checked: '2026-12-22',
  },
  {
    id: 'stokes-1996-srgb', authors: ['Michael Stokes', 'Matthew Anderson', 'Srinivasan Chandrasekar', 'Ricardo Motta'],
    title: 'A Standard Default Color Space for the Internet – sRGB', kind: 'documentation', year: 1996,
    venue: 'W3C, version 1.10; the proposal later standardized as IEC 61966-2-1', url: 'https://www.w3.org/Graphics/Color/sRGB', access: 'open',
    reading: 'Status note, author list and the conversion from CIE XYZ to sRGB', checked: '2026-12-22',
  },

  // Grating theory and the Fourier modal method (RCWA)
  {
    id: 'rayleigh-1907-gratings', authors: ['John William Strutt (Lord Rayleigh)'], citeAs: 'Rayleigh',
    title: 'On the dynamical theory of gratings', kind: 'article', year: 1907,
    venue: 'Proceedings of the Royal Society of London. Series A 79(532), 399–416', doi: '10.1098/rspa.1907.0051', url: 'https://doi.org/10.1098/rspa.1907.0051', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); publisher page blocked by a bot check', checked: '2026-09-13',
  },
  {
    id: 'burckhardt-1966-stratified-grating', authors: ['C. B. Burckhardt'],
    title: 'Diffraction of a plane wave at a sinusoidally stratified dielectric grating', kind: 'article', year: 1966,
    venue: 'Journal of the Optical Society of America 56(11), 1502–1508', doi: '10.1364/JOSA.56.001502', url: 'https://doi.org/10.1364/JOSA.56.001502', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'knop-1978-rectangular-grooves', authors: ['K. Knop'],
    title: 'Rigorous diffraction theory for transmission phase gratings with deep rectangular grooves', kind: 'article', year: 1978,
    venue: 'Journal of the Optical Society of America 68(9), 1206–1210', doi: '10.1364/JOSA.68.001206', url: 'https://doi.org/10.1364/JOSA.68.001206', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'moharam-1981-rcwa', authors: ['M. G. Moharam', 'T. K. Gaylord'],
    title: 'Rigorous coupled-wave analysis of planar-grating diffraction', kind: 'article', year: 1981,
    venue: 'Journal of the Optical Society of America 71(7), 811–818', doi: '10.1364/JOSA.71.000811', url: 'https://doi.org/10.1364/JOSA.71.000811', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'gaylord-1985-grating-diffraction', authors: ['T. K. Gaylord', 'M. G. Moharam'],
    title: 'Analysis and applications of optical diffraction by gratings', kind: 'article', year: 1985,
    venue: 'Proceedings of the IEEE 73(5), 894–937', doi: '10.1109/PROC.1985.13220', url: 'https://doi.org/10.1109/PROC.1985.13220', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'moharam-1995-binary-gratings', authors: ['M. G. Moharam', 'Eric B. Grann', 'Drew A. Pommet', 'T. K. Gaylord'],
    title: 'Formulation for stable and efficient implementation of the rigorous coupled-wave analysis of binary gratings', kind: 'article', year: 1995,
    venue: 'Journal of the Optical Society of America A 12(5), 1068–1076', doi: '10.1364/JOSAA.12.001068', url: 'https://doi.org/10.1364/JOSAA.12.001068', access: 'abstract',
    reading: 'Publisher abstract and citation metadata (author order from the publisher; the Crossref deposit lists it differently)', checked: '2026-09-13',
  },
  {
    id: 'lalanne-1996-tm-convergence', authors: ['Philippe Lalanne', 'G. Michael Morris'],
    title: 'Highly improved convergence of the coupled-wave method for TM polarization', kind: 'article', year: 1996,
    venue: 'Journal of the Optical Society of America A 13(4), 779–784', doi: '10.1364/JOSAA.13.000779', url: 'https://doi.org/10.1364/JOSAA.13.000779', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'granet-1996-tm-lamellar', authors: ['G. Granet', 'B. Guizal'],
    title: 'Efficient implementation of the coupled-wave method for metallic lamellar gratings in TM polarization', kind: 'article', year: 1996,
    venue: 'Journal of the Optical Society of America A 13(5), 1019–1023', doi: '10.1364/JOSAA.13.001019', url: 'https://doi.org/10.1364/JOSAA.13.001019', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'li-1996-fourier-factorization', authors: ['Lifeng Li'],
    title: 'Use of Fourier series in the analysis of discontinuous periodic structures', kind: 'article', year: 1996,
    venue: 'Journal of the Optical Society of America A 13(9), 1870–1876', doi: '10.1364/JOSAA.13.001870', url: 'https://doi.org/10.1364/JOSAA.13.001870', access: 'abstract',
    reading: 'Publisher abstract; its role summarized in Li (2014), §13.1', checked: '2026-09-13',
  },
  {
    id: 'li-1996-recursive-matrix', authors: ['Lifeng Li'],
    title: 'Formulation and comparison of two recursive matrix algorithms for modeling layered diffraction gratings', kind: 'article', year: 1996,
    venue: 'Journal of the Optical Society of America A 13(5), 1024–1035', doi: '10.1364/JOSAA.13.001024', url: 'https://doi.org/10.1364/JOSAA.13.001024', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'li-1997-crossed-gratings', authors: ['Lifeng Li'],
    title: 'New formulation of the Fourier modal method for crossed surface-relief gratings', kind: 'article', year: 1997,
    venue: 'Journal of the Optical Society of America A 14(10), 2758–2767', doi: '10.1364/JOSAA.14.002758', url: 'https://doi.org/10.1364/JOSAA.14.002758', access: 'abstract',
    reading: 'Publisher abstract and bibliographic record', checked: '2026-09-13',
  },
  {
    id: 'whittaker-1999-scattering-matrix', authors: ['D. M. Whittaker', 'I. S. Culshaw'],
    title: 'Scattering-matrix treatment of patterned multilayer photonic structures', kind: 'article', year: 1999,
    venue: 'Physical Review B 60(4), 2610–2618', doi: '10.1103/PhysRevB.60.2610', url: 'https://doi.org/10.1103/PhysRevB.60.2610', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'rumpf-2011-scattering-matrices', authors: ['Raymond C. Rumpf'],
    title: 'Improved formulation of scattering matrices for semi-analytical methods that is consistent with convention', kind: 'article', year: 2011,
    venue: 'Progress In Electromagnetics Research B 35, 241–261', doi: '10.2528/PIERB11083107', url: 'https://doi.org/10.2528/PIERB11083107', access: 'open',
    openUrl: 'https://www.jpier.org/0journal/work_pdf/11083107.pdf',
    reading: 'Full text: abstract, introduction and §4 (Redheffer star product and doubling algorithm)', checked: '2026-09-13',
  },
  {
    id: 'li-2014-fourier-modal-method', authors: ['Lifeng Li'],
    title: 'Fourier modal method', kind: 'chapter', year: 2014, edition: '2nd revisited ed.',
    venue: 'In E. Popov (ed.), Gratings: Theory and Numeric Applications, chapter 13, pp. 13.1–13.40; Institut Fresnel, Aix-Marseille Université, CNRS, Centrale Marseille',
    url: 'https://www.fresnel.fr/files/gratings/Second-Edition/GratingsTheoryandNumericApplicationsSecondEdition.pdf', access: 'open',
    reading: 'Book front matter; chapter 13 introduction (§13.1), §13.2.1, S-matrix algorithm (§13.5.2), concluding remarks (§13.6) and references', checked: '2026-09-13',
  },
  {
    id: 'rumpf-rcwa-lecture', undated: true, authors: ['Raymond C. Rumpf'],
    title: 'Formulation of rigorous coupled-wave analysis (RCWA)', kind: 'documentation',
    venue: 'Lecture 7a, Advanced Computation: Computational Electromagnetics, EMPossible (slides dated 6 April 2020)',
    url: 'https://empossible.net/wp-content/uploads/2019/08/Lecture-7a-RCWA-Formulation.pdf', access: 'open',
    reading: 'Existing page link; slide outline, Fourier-space Maxwell equations and scattering-matrix slides', checked: '2026-09-13',
  },
  {
    id: 'edmunds-rcwa-docs', undated: true, authors: ['Jordan Edmunds'], citeAs: 'rcwa documentation',
    title: 'Mathematics of RCWA', kind: 'documentation',
    venue: 'Rigorous Coupled Wave Analysis (rcwa Python package) documentation, Read the Docs',
    url: 'https://rcwa.readthedocs.io/en/latest/mathematics.html', access: 'open',
    reading: 'Existing page link; full page (field coefficients, mode coefficients, scattering matrices; states that it follows Rumpf’s formulation)', checked: '2026-09-13',
  },

  // Angular spectrum
  {
    id: 'kalkman-wavefield-propagation', undated: true, authors: ['Jeroen Kalkman'],
    title: 'Wavefield propagation', kind: 'documentation',
    venue: 'Advanced Optical Imaging (open online book by Jeroen Kalkman and Kristin Grussmayer), chapter 3, Delft University of Technology',
    url: 'https://qiweb.tudelft.nl/aoi/wavefieldpropagation/wavefieldpropagation/', access: 'open',
    reading: 'Existing page link; chapter 3 including §3.6 angular spectrum, and the book preface', checked: '2026-09-13',
  },
  {
    id: 'goodman-2017-fourier-optics', authors: ['Joseph W. Goodman'],
    title: 'Introduction to Fourier Optics', kind: 'book', year: 2017, edition: '4th ed.', venue: 'W. H. Freeman / Macmillan Learning',
    url: 'https://www.macmillanlearning.com/college/us/product/Introduction-to-Fourier-Optics/p/1319119166', access: 'library record',
    reading: 'Publisher record and table of contents (§3.10, The Angular Spectrum of Plane Waves)', checked: '2026-09-13',
  },

  // Coherence and thick layers
  {
    id: 'born-1999-principles-optics', authors: ['Max Born', 'Emil Wolf'],
    title: 'Principles of Optics: Electromagnetic Theory of Propagation, Interference and Diffraction of Light', kind: 'book', year: 1999, edition: '7th (expanded) ed.',
    venue: 'Cambridge University Press', doi: '10.1017/CBO9781139644181', url: 'https://doi.org/10.1017/CBO9781139644181', access: 'library record',
    reading: 'Crossref record and publisher table of contents (chapter X, Interference and diffraction with partially coherent light, pp. 554–632)', checked: '2026-09-13',
  },
  {
    id: 'postava-2002-coherent-incoherent', authors: ['Kamil Postava', 'Tomuo Yamaguchi', 'Roman Kantor'],
    title: 'Matrix description of coherent and incoherent light reflection and transmission by anisotropic multilayer structures', kind: 'article', year: 2002,
    venue: 'Applied Optics 41(13), 2521–2531', doi: '10.1364/AO.41.002521', url: 'https://doi.org/10.1364/AO.41.002521', access: 'abstract',
    reading: 'Publisher abstract; its use described in Ciompa (2018), §4.2, and Postava et al. (2024), §2.3', checked: '2026-09-13',
  },
  {
    id: 'katsidis-2002-general-tmm', authors: ['Charalambos C. Katsidis', 'Dimitrios I. Siapkas'],
    title: 'General transfer-matrix method for optical multilayer systems with coherent, partially coherent, and incoherent interference', kind: 'article', year: 2002,
    venue: 'Applied Optics 41(19), 3978–3987', doi: '10.1364/AO.41.003978', url: 'https://doi.org/10.1364/AO.41.003978', access: 'abstract',
    reading: 'Publisher abstract; context from Postava et al. (2024), §1', checked: '2026-09-13',
  },
  // Method foundations for /methods/. General references first.
  {
    id: 'joannopoulos-2008-photonic-crystals', aliases: ['https://doi.org/10.2307/j.ctvcm4gz9', 'https://ab-initio.mit.edu/book/'], authors: ['John D. Joannopoulos', 'Steven G. Johnson', 'Joshua N. Winn', 'Robert D. Meade'],
    title: 'Photonic Crystals: Molding the Flow of Light', kind: 'book', year: 2008, edition: '2nd ed.', venue: 'Princeton University Press',
    url: 'https://openlibrary.org/books/OL11182861M', access: 'library record',
    reading: 'Authors’ free PDF of the 2nd edition (ab-initio.mit.edu/book): chapter 4 introduction (pp. 44–45), chapter 6 complete-gap history (p. 96) and further reading (p. 121), appendix D “Computational Photonics” (pp. 252–264)', checked: '2026-09-13',
  },

  // Transfer and scattering matrices
  {
    id: 'abeles-1950-stratified-media', aliases: ['https://doi.org/10.1051/anphys/195012050706'], authors: ['Florin Abelès'],
    title: 'Recherches sur la propagation des ondes électromagnétiques sinusoïdales dans les milieux stratifiés', kind: 'article', year: 1950,
    venue: 'Annales de Physique 12(5), 596–640', doi: '10.1051/anphys/195012050596', url: 'https://doi.org/10.1051/anphys/195012050596', access: 'library record',
    reading: 'Crossref record only (other indexes add the subtitle “Application aux couches minces”); its role taken from Berreman (1972), abstract', checked: '2026-09-13',
  },
  {
    id: 'berreman-1972-4x4-matrix', authors: ['Dwight W. Berreman'],
    title: 'Optics in Stratified and Anisotropic Media: 4×4-Matrix Formulation', kind: 'article', year: 1972,
    venue: 'Journal of the Optical Society of America 62(4), 502', doi: '10.1364/JOSA.62.000502', url: 'https://doi.org/10.1364/JOSA.62.000502', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'yeh-1979-birefringent-layers', authors: ['Pochi Yeh'],
    title: 'Electromagnetic propagation in birefringent layered media', kind: 'article', year: 1979,
    venue: 'Journal of the Optical Society of America 69(5), 742', doi: '10.1364/JOSA.69.000742', url: 'https://doi.org/10.1364/JOSA.69.000742', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'ko-1988-scattering-matrix-tunnelling', authors: ['David Yuk Kei Ko', 'J. C. Inkson'],
    title: 'Matrix method for tunneling in heterostructures: Resonant tunneling in multilayer systems', kind: 'article', year: 1988,
    venue: 'Physical Review B 38(14), 9945–9951', doi: '10.1103/PhysRevB.38.9945', url: 'https://doi.org/10.1103/PhysRevB.38.9945', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'benisty-1998-source-terms', authors: ['H. Benisty', 'R. Stanley', 'M. Mayer'],
    title: 'Method of source terms for dipole emission modification in modes of arbitrary planar structures', kind: 'article', year: 1998,
    venue: 'Journal of the Optical Society of America A 15(5), 1192', doi: '10.1364/JOSAA.15.001192', url: 'https://doi.org/10.1364/JOSAA.15.001192', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },

  // Beam propagation
  {
    id: 'feit-1978-graded-index-fibers', authors: ['M. D. Feit', 'J. A. Fleck'],
    title: 'Light propagation in graded-index optical fibers', kind: 'article', year: 1978,
    venue: 'Applied Optics 17(24), 3990', doi: '10.1364/AO.17.003990', url: 'https://doi.org/10.1364/AO.17.003990', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'hadley-1992-wide-angle-bpm', authors: ['G. Ronald Hadley'],
    title: 'Wide-angle beam propagation using Padé approximant operators', kind: 'article', year: 1992,
    venue: 'Optics Letters 17(20), 1426', doi: '10.1364/OL.17.001426', url: 'https://doi.org/10.1364/OL.17.001426', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },

  // Finite-difference time-domain
  {
    id: 'yee-1966-fdtd', authors: ['Kane S. Yee'],
    title: 'Numerical solution of initial boundary value problems involving Maxwell’s equations in isotropic media', kind: 'article', year: 1966,
    venue: 'IEEE Transactions on Antennas and Propagation 14(3), 302–307', doi: '10.1109/TAP.1966.1138693', url: 'https://doi.org/10.1109/TAP.1966.1138693', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); author initials from the Oskooi et al. (2010) reference list; grid described in Joannopoulos et al. (2008), appendix D', checked: '2026-09-13',
  },
  {
    id: 'taflove-1980-fdtd-penetration', authors: ['Allen Taflove'],
    title: 'Application of the Finite-Difference Time-Domain Method to Sinusoidal Steady-State Electromagnetic-Penetration Problems', kind: 'article', year: 1980,
    venue: 'IEEE Transactions on Electromagnetic Compatibility EMC-22(3), 191–202', doi: '10.1109/TEMC.1980.303879', url: 'https://doi.org/10.1109/TEMC.1980.303879', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'berenger-1994-pml', authors: ['Jean-Pierre Berenger'],
    title: 'A perfectly matched layer for the absorption of electromagnetic waves', kind: 'article', year: 1994,
    venue: 'Journal of Computational Physics 114(2), 185–200', doi: '10.1006/jcph.1994.1159', url: 'https://doi.org/10.1006/jcph.1994.1159', access: 'paywalled',
    reading: 'Crossref record only (title-level); abstract not available to this check', checked: '2026-09-13',
  },
  {
    id: 'taflove-2005-computational-electrodynamics', authors: ['Allen Taflove', 'Susan C. Hagness'],
    title: 'Computational Electrodynamics: The Finite-Difference Time-Domain Method', kind: 'book', year: 2005, edition: '3rd ed.', venue: 'Artech House',
    url: 'https://openlibrary.org/books/OL3423254M', access: 'library record',
    reading: 'Library record (edition, year, publisher); not read. Recommended as the FDTD reference by Joannopoulos et al. (2008, p. 263) and Oskooi et al. (2010)', checked: '2026-09-13',
  },
  {
    id: 'oskooi-2010-meep', authors: ['Ardavan F. Oskooi', 'David Roundy', 'Mihai Ibanescu', 'Peter Bermel', 'J. D. Joannopoulos', 'Steven G. Johnson'],
    title: 'Meep: A flexible free-software package for electromagnetic simulations by the FDTD method', kind: 'article', year: 2010,
    venue: 'Computer Physics Communications 181(3), 687–702', doi: '10.1016/j.cpc.2009.11.008', url: 'https://doi.org/10.1016/j.cpc.2009.11.008', access: 'paywalled',
    openUrl: 'https://math.mit.edu/~stevenj/papers/OskooiRo10.pdf',
    reading: 'Author manuscript: abstract, §1 introduction, §2 grids and boundary conditions (opening), reference list', checked: '2026-09-13',
  },

  // Finite-element method
  {
    id: 'reddy-1994-fem-eigenvalue', authors: ['C. J. Reddy', 'Manohar D. Deshpande', 'C. R. Cockrell', 'Fred B. Beck'],
    title: 'Finite element method for eigenvalue problems in electromagnetics', kind: 'report', year: 1994,
    venue: 'NASA Technical Paper 3485, NASA Langley Research Center', url: 'https://ntrs.nasa.gov/citations/19950011772', access: 'open',
    openUrl: 'https://ntrs.nasa.gov/api/citations/19950011772/downloads/19950011772.pdf',
    reading: 'Full PDF: abstract, §1 introduction, edge-element discussion in §2.2.1, reference list', checked: '2026-09-13',
  },
  {
    id: 'jin-2014-fem-electromagnetics', authors: ['Jian-Ming Jin'],
    title: 'The Finite Element Method in Electromagnetics', kind: 'book', year: 2014, edition: '3rd ed.', venue: 'Wiley-IEEE Press',
    url: 'https://www.wiley.com/en-us/The+Finite+Element+Method+in+Electromagnetics%2C+3rd+Edition-p-9781118571361', access: 'library record',
    reading: 'Publisher record (edition, March 2014, Wiley-IEEE Press); not read', checked: '2026-09-13',
  },

  // Plane-wave expansion and guided-mode expansion
  {
    id: 'yablonovitch-1987-inhibited-emission', authors: ['Eli Yablonovitch'],
    title: 'Inhibited Spontaneous Emission in Solid-State Physics and Electronics', kind: 'article', year: 1987,
    venue: 'Physical Review Letters 58(20), 2059–2062', doi: '10.1103/PhysRevLett.58.2059', url: 'https://doi.org/10.1103/PhysRevLett.58.2059', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); historical role from Joannopoulos et al. (2008), p. 121', checked: '2026-09-13',
  },
  {
    id: 'john-1987-photon-localization', authors: ['Sajeev John'],
    title: 'Strong localization of photons in certain disordered dielectric superlattices', kind: 'article', year: 1987,
    venue: 'Physical Review Letters 58(23), 2486–2489', doi: '10.1103/PhysRevLett.58.2486', url: 'https://doi.org/10.1103/PhysRevLett.58.2486', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); historical role from Joannopoulos et al. (2008), p. 121', checked: '2026-09-13',
  },
  {
    id: 'leung-1990-fcc-photonic-bands', authors: ['K. M. Leung', 'Y. F. Liu'],
    title: 'Full vector wave calculation of photonic band structures in face-centered-cubic dielectric media', kind: 'article', year: 1990,
    venue: 'Physical Review Letters 65(21), 2646–2649', doi: '10.1103/PhysRevLett.65.2646', url: 'https://doi.org/10.1103/PhysRevLett.65.2646', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'zhang-1990-bloch-maxwell', authors: ['Ze Zhang', 'Sashi Satpathy'],
    title: 'Electromagnetic wave propagation in periodic structures: Bloch wave solution of Maxwell’s equations', kind: 'article', year: 1990,
    venue: 'Physical Review Letters 65(21), 2650–2653', doi: '10.1103/PhysRevLett.65.2650', url: 'https://doi.org/10.1103/PhysRevLett.65.2650', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'ho-1990-photonic-gap', authors: ['K. M. Ho', 'C. T. Chan', 'C. M. Soukoulis'],
    title: 'Existence of a photonic gap in periodic dielectric structures', kind: 'article', year: 1990,
    venue: 'Physical Review Letters 65(25), 3152–3155', doi: '10.1103/PhysRevLett.65.3152', url: 'https://doi.org/10.1103/PhysRevLett.65.3152', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); historical role from Joannopoulos et al. (2008), p. 96', checked: '2026-09-13',
  },
  {
    id: 'johnson-2001-block-iterative-planewave', authors: ['Steven G. Johnson', 'J. D. Joannopoulos'],
    title: 'Block-iterative frequency-domain methods for Maxwell’s equations in a planewave basis', kind: 'article', year: 2001,
    venue: 'Optics Express 8(3), 173–190', doi: '10.1364/OE.8.000173', url: 'https://doi.org/10.1364/OE.8.000173', access: 'open',
    reading: 'Abstract (OpenAlex copy); page range from Oskooi et al. (2010) reference list; program name from Joannopoulos et al. (2008), p. 264', checked: '2026-09-13',
  },
  {
    id: 'andreani-2006-guided-mode-expansion', authors: ['Lucio Claudio Andreani', 'Dario Gerace'],
    title: 'Photonic-crystal slabs with a triangular lattice of triangular holes investigated using a guided-mode expansion method', kind: 'article', year: 2006,
    venue: 'Physical Review B 73(23), 235114', doi: '10.1103/PhysRevB.73.235114', url: 'https://doi.org/10.1103/PhysRevB.73.235114', access: 'abstract',
    openUrl: 'https://arxiv.org/abs/0706.0395',
    reading: 'arXiv manuscript (v1): abstract and §I introduction, opening of §II', checked: '2026-09-13',
  },
  {
    id: 'zanotti-2024-legume', authors: ['Simone Zanotti', 'Momchil Minkov', 'Davide Nigro', 'Dario Gerace', 'Shanhui Fan', 'Lucio Claudio Andreani'],
    title: 'Legume: A free implementation of the guided-mode expansion method for photonic crystal slabs', kind: 'article', year: 2024,
    venue: 'Computer Physics Communications 304, 109286', doi: '10.1016/j.cpc.2024.109286', url: 'https://doi.org/10.1016/j.cpc.2024.109286', access: 'open',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },

  // Multipole / T-matrix
  {
    id: 'waterman-1965-matrix-scattering', authors: ['P. C. Waterman'],
    title: 'Matrix formulation of electromagnetic scattering', kind: 'article', year: 1965,
    venue: 'Proceedings of the IEEE 53(8), 805–812', doi: '10.1109/PROC.1965.4058', url: 'https://doi.org/10.1109/PROC.1965.4058', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'beutel-2024-treams', authors: ['Dominik Beutel', 'Ivan Fernandez-Corbaton', 'Carsten Rockstuhl'],
    title: 'treams – a T-matrix-based scattering code for nanophotonics', kind: 'article', year: 2024,
    venue: 'Computer Physics Communications 297, 109076', doi: '10.1016/j.cpc.2023.109076', url: 'https://doi.org/10.1016/j.cpc.2023.109076', access: 'paywalled',
    openUrl: 'https://arxiv.org/abs/2309.03182',
    reading: 'arXiv manuscript (v1): abstract, program summary, §1 introduction, opening of §2.2, reference [1]', checked: '2026-09-13',
  },

  // Active, resonant and time-varying models: one entry point each
  {
    id: 'san-miguel-1995-vcsel-polarization', authors: ['M. San Miguel', 'Q. Feng', 'J. V. Moloney'],
    title: 'Light-polarization dynamics in surface-emitting semiconductor lasers', kind: 'article', year: 1995,
    venue: 'Physical Review A 52(2), 1728–1739', doi: '10.1103/PhysRevA.52.1728', url: 'https://doi.org/10.1103/PhysRevA.52.1728', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'ziolkowski-1995-maxwell-bloch-fdtd', authors: ['Richard W. Ziolkowski', 'John M. Arnold', 'Daniel M. Gogny'],
    title: 'Ultrafast pulse interactions with two-level atoms', kind: 'article', year: 1995,
    venue: 'Physical Review A 52(4), 3082–3094', doi: '10.1103/PhysRevA.52.3082', url: 'https://doi.org/10.1103/PhysRevA.52.3082', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'tureci-2006-self-consistent-lasing', authors: ['Hakan E. Türeci', 'A. Douglas Stone', 'B. Collier'],
    title: 'Self-consistent multimode lasing theory for complex or random lasing media', kind: 'article', year: 2006,
    venue: 'Physical Review A 74(4), 043822', doi: '10.1103/PhysRevA.74.043822', url: 'https://doi.org/10.1103/PhysRevA.74.043822', access: 'abstract',
    openUrl: 'https://arxiv.org/abs/cond-mat/0605673',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'fan-2002-guided-resonances', authors: ['Shanhui Fan', 'J. D. Joannopoulos'],
    title: 'Analysis of guided resonances in photonic crystal slabs', kind: 'article', year: 2002,
    venue: 'Physical Review B 65, 235112', doi: '10.1103/PhysRevB.65.235112', url: 'https://doi.org/10.1103/PhysRevB.65.235112', access: 'paywalled',
    reading: 'Whole text: structure, equations 2 to 10, figure captions and the printed qualities; the figures were not measured', checked: '2026-12-24',
  },
  {
    id: 'fan-2003-temporal-coupled-mode', authors: ['Shanhui Fan', 'Wonjoo Suh', 'J. D. Joannopoulos'],
    title: 'Temporal coupled-mode theory for the Fano resonance in optical resonators', kind: 'article', year: 2003,
    venue: 'Journal of the Optical Society of America A 20(3), 569', doi: '10.1364/JOSAA.20.000569', url: 'https://doi.org/10.1364/JOSAA.20.000569', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'lalanne-2018-quasinormal-modes', authors: ['Philippe Lalanne', 'Wei Yan', 'Kevin Vynck', 'Christophe Sauvan', 'Jean-Paul Hugonin'],
    title: 'Light Interaction with Photonic and Plasmonic Resonances', kind: 'article', year: 2018,
    venue: 'Laser & Photonics Reviews 12(5), 1700113', doi: '10.1002/lpor.201700113', url: 'https://doi.org/10.1002/lpor.201700113', access: 'open',
    reading: 'Crossref record and abstract', checked: '2026-09-13',
  },
  {
    id: 'galiffi-2022-time-varying-media', authors: ['Emanuele Galiffi', 'Romain Tirole', 'Shixiong Yin', 'Huanan Li', 'Stefano Vezzoli', 'Paloma A. Huidobro', 'Mário G. Silveirinha', 'Riccardo Sapienza', 'Andrea Alù', 'J. B. Pendry'],
    title: 'Photonics of time-varying media', kind: 'article', year: 2022,
    venue: 'Advanced Photonics 4(1), 014002', doi: '10.1117/1.AP.4.1.014002', url: 'https://doi.org/10.1117/1.AP.4.1.014002', access: 'open',
    reading: 'Crossref record and abstract (OpenAlex copy)', checked: '2026-09-13',
  },
  {
    id: 'jensen-2011-topology-optimization', authors: ['J. S. Jensen', 'O. Sigmund'],
    title: 'Topology optimization for nano-photonics', kind: 'article', year: 2011,
    venue: 'Laser & Photonics Reviews 5(2), 308–321 (online 2010)', doi: '10.1002/lpor.201000014', url: 'https://doi.org/10.1002/lpor.201000014', access: 'abstract',
    reading: 'Crossref record and abstract', checked: '2026-09-13',
  },
  {
    id: 'lin-2022-augmented-partial-factorization', authors: ['Ho-Chun Lin', 'Zeyu Wang', 'Chia Wei Hsu'],
    title: 'Fast multi-source nanophotonic simulations using augmented partial factorization', kind: 'article', year: 2022,
    venue: 'Nature Computational Science 2(12), 815–822', doi: '10.1038/s43588-022-00370-6', url: 'https://doi.org/10.1038/s43588-022-00370-6', access: 'abstract',
    reading: 'Crossref record and abstract', checked: '2026-09-13',
  },

  {
    id: 'antos-2005-thick-plate-gratings', authors: ['Roman Antos', 'Jaromir Pistora', 'Ivan Ohlidal', 'Kamil Postava', 'Jan Mistrik', 'Tomuo Yamaguchi', 'Stefan Visnovsky', 'Masahiro Horie'],
    title: 'Specular spectroscopic ellipsometry for the critical dimension monitoring of gratings fabricated on a thick transparent plate', kind: 'article', year: 2005,
    venue: 'Journal of Applied Physics 97(5), 053107', doi: '10.1063/1.1854728', url: 'https://doi.org/10.1063/1.1854728', access: 'abstract',
    reading: 'Crossref record and abstract (OpenAlex copy); characterized in Ciompa (2018), §1', checked: '2026-09-13',
  },

  // Workbench solvers and the results they are checked against
  {
    id: 'schuster-2007-normal-vector', authors: ['Thomas Schuster', 'Johannes Ruoff', 'Norbert Kerwien', 'Stephan Rafler', 'Wolfgang Osten'],
    title: 'Normal vector method for convergence improvement using the RCWA for crossed gratings', kind: 'article', year: 2007,
    venue: 'Journal of the Optical Society of America A 24(9), 2880', doi: '10.1364/JOSAA.24.002880', url: 'https://doi.org/10.1364/JOSAA.24.002880', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'granet-1999-adaptive-resolution', authors: ['Gérard Granet'],
    title: 'Reformulation of the lamellar grating problem through the concept of adaptive spatial resolution', kind: 'article', year: 1999,
    venue: 'Journal of the Optical Society of America A 16(10), 2510', doi: '10.1364/JOSAA.16.002510', url: 'https://doi.org/10.1364/JOSAA.16.002510', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'popov-2001-differential', authors: ['Evgeny Popov', 'Michel Nevière'],
    title: 'Maxwell equations in Fourier space: fast-converging formulation for diffraction by arbitrary shaped, periodic, anisotropic media', kind: 'article', year: 2001,
    venue: 'Journal of the Optical Society of America A 18(11), 2886', doi: '10.1364/JOSAA.18.002886', url: 'https://doi.org/10.1364/JOSAA.18.002886', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'chandezon-1980-coordinate', authors: ['J. Chandezon', 'G. Raoult', 'D. Maystre'],
    title: 'A new theoretical method for diffraction gratings and its numerical application', kind: 'article', year: 1980,
    venue: 'Journal of Optics 11(4), 235–241', doi: '10.1088/0150-536X/11/4/005', url: 'https://doi.org/10.1088/0150-536X/11/4/005', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'silberstein-2001-aperiodic', authors: ['Eric Silberstein', 'Philippe Lalanne', 'Jean-Paul Hugonin', 'Qing Cao'],
    title: 'Use of grating theories in integrated optics', kind: 'article', year: 2001,
    venue: 'Journal of the Optical Society of America A 18(11), 2865', doi: '10.1364/JOSAA.18.002865', url: 'https://doi.org/10.1364/JOSAA.18.002865', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'richmond-1965-dielectric-cylinder', authors: ['J. Richmond'],
    title: 'Scattering by a dielectric cylinder of arbitrary cross section shape', kind: 'article', year: 1965,
    venue: 'IEEE Transactions on Antennas and Propagation 13(3), 334–341', doi: '10.1109/TAP.1965.1138427', url: 'https://doi.org/10.1109/TAP.1965.1138427', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-22',
  },
  {
    id: 'park-2026-mode-free-rcwa', authors: ['Hyoseok Park', 'Yeonsang Park'],
    title: 'Mode-Free Rigorous Coupled-Wave Analysis with Fast and Accurate Gradients for Inverse Design', kind: 'preprint', year: 2026,
    venue: 'arXiv:2611.30305', url: 'https://arxiv.org/abs/2611.30305', access: 'open',
    reading: 'arXiv version: abstract and the propagation of a layer without its modes', checked: '2026-12-23',
  },
  {
    id: 'edee-2018-polynomial-modal', authors: ['K. Edee', 'J.-P. Plumey', 'A. Moreau', 'B. Guizal'],
    title: 'Matched coordinates in the framework of polynomial modal methods for complex metasurface modeling', kind: 'article', year: 2018,
    venue: 'Journal of the Optical Society of America A 35(4), 608', doi: '10.1364/JOSAA.35.000608', url: 'https://doi.org/10.1364/JOSAA.35.000608', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-23',
  },
  {
    id: 'rao-1982-rwg', authors: ['S. Rao', 'D. Wilton', 'A. Glisson'],
    title: 'Electromagnetic scattering by surfaces of arbitrary shape', kind: 'article', year: 1982,
    venue: 'IEEE Transactions on Antennas and Propagation 30(3), 409–418', doi: '10.1109/TAP.1982.1142818', url: 'https://doi.org/10.1109/TAP.1982.1142818', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-23',
  },
  {
    id: 'vico-2016-truncated-kernels', authors: ['Felipe Vico', 'Leslie Greengard', 'Miguel Ferrando'],
    title: 'Fast convolution with free-space Green’s functions', kind: 'article', year: 2016,
    venue: 'Journal of Computational Physics 323, 191–203; arXiv:1604.03155', doi: '10.1016/j.jcp.2016.07.028', url: 'https://doi.org/10.1016/j.jcp.2016.07.028', access: 'open',
    reading: 'Crossref and arXiv bibliographic records only', checked: '2026-12-23',
  },
  {
    id: 'nasa-grid-convergence', authors: ['NASA Glenn Research Center'], citeAs: 'NASA',
    title: 'Examining Spatial (Grid) Convergence', kind: 'documentation', year: 2021,
    venue: 'NPARC Alliance CFD Verification and Validation, tutorial', url: 'https://www.grc.nasa.gov/www/wind/valid/tutorial/spatconv.html', access: 'open',
    reading: 'Order of convergence, Richardson extrapolation, grid convergence index and its safety factors', checked: '2026-12-25',
  },
  {
    id: 'roache-1994-grid-refinement', authors: ['P. J. Roache'],
    title: 'Perspective: A Method for Uniform Reporting of Grid Refinement Studies', kind: 'article', year: 1994,
    venue: 'Journal of Fluids Engineering 116(3), 405–413', doi: '10.1115/1.2910291', url: 'https://doi.org/10.1115/1.2910291', access: 'library record',
    reading: 'Bibliographic record only', checked: '2026-12-25',
  },
  {
    id: 'yurkin-2006-dda-convergence', authors: ['Maxim A. Yurkin', 'Valeri P. Maltsev', 'Alfons G. Hoekstra'],
    title: 'Convergence of the discrete dipole approximation. I. Theoretical analysis', kind: 'article', year: 2006,
    venue: 'Journal of the Optical Society of America A 23(10), 2578–2591; arXiv:0704.0033', doi: '10.1364/JOSAA.23.002578', url: 'https://doi.org/10.1364/JOSAA.23.002578', access: 'open',
    reading: 'arXiv version 2 (2022): test cases and table 1', checked: '2026-12-23',
  },
  {
    id: 'rozova-2012-vcsel-fem', authors: ['Maria Rozova', 'Jan Pomplun', 'Lin Zschiedrich', 'Frank Schmidt', 'Sven Burger'],
    title: '3D finite element simulation of optical modes in VCSELs', kind: 'article', year: 2012,
    venue: 'Proceedings of SPIE 8255, 82550K; arXiv:1111.4393', doi: '10.1117/12.906372', url: 'https://doi.org/10.1117/12.906372', access: 'open',
    reading: 'arXiv version: device, method and numerical results', checked: '2026-12-23',
  },
  {
    id: 'chung-2015-grating-mirrors', authors: ['Il-Sug Chung'],
    title: 'Study on differences between high contrast grating reflectors for TM and TE polarizations and their impact on VCSEL designs', kind: 'article', year: 2015,
    venue: 'Optics Express 23, 16730; arXiv:1506.00161', doi: '10.1364/OE.23.016730', url: 'https://doi.org/10.1364/OE.23.016730', access: 'open',
    reading: 'arXiv version: designs, spectra and figure 7', checked: '2026-12-23',
  },
  {
    id: 'sturmberg-2014-nanowire-arrays', authors: ['Björn C. P. Sturmberg', 'Kokou B. Dossou', 'Lindsay C. Botten', 'Ara A. Asatryan', 'Christopher G. Poulton', 'Ross C. McPhedran', 'C. Martijn de Sterke'],
    title: 'Optimizing Photovoltaic Charge Generation of Nanowire Arrays: A Simple Semi-Analytic Approach', kind: 'article', year: 2014,
    venue: 'ACS Photonics 1(8), 683–689; arXiv:1412.5224', doi: '10.1021/ph500212y', url: 'https://doi.org/10.1021/ph500212y', access: 'open',
    reading: 'arXiv version: model, optimized arrays and currents; material table of the program EMUstack', checked: '2026-12-23',
  },
  {
    id: 'zhang-2024-biperiodic-modes', authors: ['Nan Zhang', 'Ya Yan Lu'],
    title: 'An efficient method for calculating resonant modes in biperiodic photonic structures', kind: 'preprint', year: 2024,
    venue: 'arXiv:2403.04459', url: 'https://arxiv.org/abs/2403.04459', access: 'open',
    reading: 'Section 6: photonic crystal slab, tables 1 and 2', checked: '2026-12-23',
  },
  {
    id: 'camfr-vcsel-tutorial', authors: ['Peter Bienstman'],
    title: 'CAMFR manual: VCSEL', kind: 'documentation', year: 2007,
    venue: 'CAMFR documentation', url: 'https://camfr.sourceforge.net/docs/camfr_12.html', access: 'open',
    reading: 'Layer list and indices of the COST 268 laser', checked: '2026-12-23',
  },
  {
    id: 'astm-g173-sunlight', authors: ['ASTM International'],
    title: 'ASTM G173-03 reference spectra derived from SMARTS 2.9.2', kind: 'dataset', year: 2003,
    venue: 'Table distributed with pvlib', url: 'https://github.com/pvlib/pvlib-python/blob/main/pvlib/data/ASTMG173.csv', access: 'open',
    reading: 'Global and direct columns, 300 to 1200 nm; global column to 4000 nm', checked: '2026-12-23',
  },
  {
    id: 'aspnes-1983-semiconductors', authors: ['D. E. Aspnes', 'A. A. Studna'],
    title: 'Dielectric functions and optical parameters of Si, Ge, GaP, GaAs, GaSb, InP, InAs, and InSb from 1.5 to 6.0 eV', kind: 'article', year: 1983,
    venue: 'Physical Review B 27, 985–1009', doi: '10.1103/PhysRevB.27.985', url: 'https://doi.org/10.1103/PhysRevB.27.985', access: 'paywalled',
    reading: 'InP table as distributed by refractiveindex.info', checked: '2026-12-23',
  },
  {
    id: 'bohren-1998-small-particles', authors: ['Craig F. Bohren', 'Donald R. Huffman'],
    title: 'Absorption and Scattering of Light by Small Particles', kind: 'book', year: 1998, edition: '1st ed.',
    venue: 'Wiley', doi: '10.1002/9783527618156', url: 'https://doi.org/10.1002/9783527618156', access: 'library record',
    reading: 'Crossref bibliographic record only', checked: '2026-12-23',
  },
  {
    id: 'demesy-2013-fem-chapter', authors: ['Guillaume Demésy', 'Frédéric Zolla', 'André Nicolet', 'Benjamin Vial'],
    title: 'Finite Element Method', kind: 'chapter', year: 2013,
    venue: 'Chapter 5 in Gratings: Theory and Numeric Applications, ed. E. Popov; arXiv:1302.1032', url: 'https://arxiv.org/abs/1302.1032', access: 'open',
    reading: 'arXiv version: numerical results and tables 5.1 and 5.4–5.7', checked: '2026-12-22',
  },
  {
    id: 'maystre-2014-integral-method', authors: ['Daniel Maystre', 'Evgeny Popov'],
    title: 'Integral Method for Gratings', kind: 'chapter', year: 2014,
    venue: 'Chapter 4 in Gratings: Theory and Numeric Applications, second revisited edition, ed. E. Popov; arXiv:1406.0313', url: 'https://arxiv.org/abs/1406.0313', access: 'open',
    reading: 'arXiv version: numerical examples and tables 4.4–4.6', checked: '2026-12-22',
  },
  {
    id: 'mpb-scheme-tutorial', authors: ['MIT Photonic Bands contributors'], citeAs: 'MPB tutorial',
    title: 'Scheme Tutorial', kind: 'documentation', undated: true,
    venue: 'MPB documentation, Read the Docs', url: 'https://mpb.readthedocs.io/en/latest/Scheme_Tutorial/', access: 'open',
    reading: 'Square and triangular lattices of rods: printed band gaps', checked: '2026-12-22',
  },
  {
    id: 'fink-1998-omnidirectional', authors: ['Yoel Fink', 'Joshua N. Winn', 'Shanhui Fan', 'Chiping Chen', 'Jurgen Michel', 'John D. Joannopoulos', 'Edwin L. Thomas'],
    title: 'A Dielectric Omnidirectional Reflector', kind: 'article', year: 1998,
    venue: 'Science 282(5394), 1679–1682', doi: '10.1126/science.282.5394.1679', url: 'https://doi.org/10.1126/science.282.5394.1679', access: 'paywalled',
    reading: 'Whole paper: equations 5 and 6, table 1, figures 2–4 and the notes on the layers', checked: '2026-12-24',
  },
  {
    id: 'mateus-2004-broadband-mirror', authors: ['C. F. R. Mateus', 'M. C. Y. Huang', 'Y. Deng', 'A. R. Neureuther', 'C. J. Chang-Hasnain'],
    title: 'Ultrabroadband Mirror Using Low-Index Cladded Subwavelength Grating', kind: 'article', year: 2004,
    venue: 'IEEE Photonics Technology Letters 16(2), 518–520', doi: '10.1109/LPT.2003.821258', url: 'https://doi.org/10.1109/LPT.2003.821258', access: 'paywalled',
    reading: 'Crossref bibliographic record only; the numbers on this site come from the patent', checked: '2026-12-24',
  },
  {
    id: 'lin-1998-woodpile', authors: ['S. Y. Lin', 'J. G. Fleming', 'D. L. Hetherington', 'B. K. Smith', 'R. Biswas', 'K. M. Ho', 'M. M. Sigalas', 'W. Zubrzycki', 'S. R. Kurtz', 'Jim Bur'],
    title: 'A three-dimensional photonic crystal operating at infrared wavelengths', kind: 'article', year: 1998,
    venue: 'Nature 394, 251–253', doi: '10.1038/28343', url: 'https://doi.org/10.1038/28343', access: 'paywalled',
    reading: 'Abstract only; the sizes and curves on this site come from the patent of the same group', checked: '2026-12-24',
  },
  {
    id: 'fleming-1999-woodpile-patent', authors: ['James G. Fleming', 'Shawn-Yu Lin', 'Dale L. Hetherington', 'Bradley K. Smith'],
    title: 'Use of chemical-mechanical polishing for fabricating photonic bandgap structures', kind: 'report', year: 1999,
    venue: 'US patent 5,998,298, filed 1998', url: 'https://patents.google.com/patent/US5998298A/en', access: 'open',
    reading: 'Description: sizes of the second example, figures 4 and 5 and how they were measured', checked: '2026-12-24',
  },
  {
    id: 'chang-hasnain-2007-grating-patent', authors: ['Connie J. Chang-Hasnain', 'Carlos Fernando Rondina Mateus', 'Michael Chung-Yi Huang'],
    title: 'Ultra broadband mirror using subwavelength grating', kind: 'report', year: 2007,
    venue: 'US patent 7,304,781 B2, filed 2006, priority 2004', url: 'https://patents.google.com/patent/US7304781', access: 'open',
    reading: 'Examples 1–4 of the description: materials, sizes and reflection bands', checked: '2026-12-24',
  },
  {
    id: 'garcia-etxarri-2011-silicon-spheres', authors: ['A. García-Etxarri', 'R. Gómez-Medina', 'L. S. Froufe-Pérez', 'C. López', 'L. Chantada', 'F. Scheffold', 'J. Aizpurua', 'M. Nieto-Vesperinas', 'J. J. Sáenz'],
    title: 'Strong magnetic response of submicron Silicon particles in the infrared', kind: 'article', year: 2011,
    venue: 'Optics Express 19(6), 4815–4826; arXiv:1005.5446', doi: '10.1364/OE.19.004815', url: 'https://doi.org/10.1364/OE.19.004815', access: 'open', openUrl: 'https://arxiv.org/abs/1005.5446',
    reading: 'arXiv version: equations 2–6 and figures 2–4', checked: '2026-12-24',
  },
  {
    id: 'hsu-2013-trapped-light', authors: ['Chia Wei Hsu', 'Bo Zhen', 'Jeongwon Lee', 'Song-Liang Chua', 'Steven G. Johnson', 'John D. Joannopoulos', 'Marin Soljačić'],
    title: 'Observation of trapped light within the radiation continuum', kind: 'article', year: 2013,
    venue: 'Nature 499(7457), 188–191', doi: '10.1038/nature12289', url: 'https://doi.org/10.1038/nature12289', access: 'paywalled',
    reading: 'Author manuscript: structure, figures 1, 3 and 4, and the methods', checked: '2026-12-24',
  },
  {
    id: 'raman-2014-daytime-cooling', authors: ['Aaswath P. Raman', 'Marc Abou Anoma', 'Linxiao Zhu', 'Eden Rephaeli', 'Shanhui Fan'],
    title: 'Passive radiative cooling below ambient air temperature under direct sunlight', kind: 'article', year: 2014,
    venue: 'Nature 515, 540–544', doi: '10.1038/nature13883', url: 'https://doi.org/10.1038/nature13883', access: 'paywalled',
    reading: 'Full text, equations 1 to 4, figures 1 to 4 and methods', checked: '2026-12-24',
  },
  {
    id: 'franta-2015-hafnia', authors: ['Daniel Franta', 'David Nečas', 'Ivan Ohlídal'],
    title: 'Universal dispersion model for characterization of optical thin films over a wide spectral range: application to hafnia', kind: 'article', year: 2015,
    venue: 'Applied Optics 54(31), 9108–9119', doi: '10.1364/AO.54.009108', url: 'https://doi.org/10.1364/AO.54.009108', access: 'paywalled',
    reading: 'Table of n and k as distributed by refractiveindex.info', checked: '2026-12-24',
  },
  {
    id: 'franta-2016-silica', authors: ['Daniel Franta', 'David Nečas', 'Ivan Ohlídal', 'Angelo Giglia'],
    title: 'Optical characterization of SiO2 thin films using universal dispersion model over wide spectral range', kind: 'conference', year: 2016,
    venue: 'Proceedings of SPIE 9890, 989014', doi: '10.1117/12.2227580', url: 'https://doi.org/10.1117/12.2227580', access: 'paywalled',
    reading: 'Table of n and k at 25 °C as distributed by refractiveindex.info', checked: '2026-12-24',
  },
  {
    id: 'yang-2015-silver', authors: ['Honghua U. Yang', "Jeffrey D'Archangel", 'Michael L. Sundheimer', 'Eric Tucker', 'Glenn D. Boreman', 'Markus B. Raschke'],
    title: 'Optical dielectric function of silver', kind: 'article', year: 2015,
    venue: 'Physical Review B 91, 235137', doi: '10.1103/PhysRevB.91.235137', url: 'https://doi.org/10.1103/PhysRevB.91.235137', access: 'paywalled',
    reading: 'Table of n and k as distributed by refractiveindex.info', checked: '2026-12-24',
  },
  {
    id: 'martin-moreno-2001-hole-arrays', authors: ['L. Martín-Moreno', 'F. J. García-Vidal', 'H. J. Lezec', 'K. M. Pellerin', 'T. Thio', 'J. B. Pendry', 'T. W. Ebbesen'],
    title: 'Theory of extraordinary optical transmission through subwavelength hole arrays', kind: 'article', year: 2001,
    venue: 'Physical Review Letters 86(6), 1114–1117', doi: '10.1103/PhysRevLett.86.1114', url: 'https://doi.org/10.1103/PhysRevLett.86.1114', openUrl: 'https://arxiv.org/abs/cond-mat/0008204', access: 'paywalled',
    reading: 'Author manuscript, arXiv:cond-mat/0008204: the text, equations 1 and 2, and figures 1 to 4', checked: '2026-12-24',
  },
  {
    id: 'khorasaninejad-2016-metalens', authors: ['Mohammadreza Khorasaninejad', 'Wei Ting Chen', 'Robert C. Devlin', 'Jaewon Oh', 'Alexander Y. Zhu', 'Federico Capasso'],
    title: 'Metalenses at visible wavelengths: Diffraction-limited focusing and subwavelength resolution imaging', kind: 'article', year: 2016,
    venue: 'Science 352(6290), 1190–1194', doi: '10.1126/science.aaf6644', url: 'https://doi.org/10.1126/science.aaf6644', access: 'paywalled',
    reading: 'Crossref bibliographic record only; the numbers on this site come from the patent', checked: '2026-12-24',
  },
  {
    id: 'capasso-2021-metalens-patent', authors: ['Federico Capasso', 'Wei-Ting Chen', 'Robert C. Devlin', 'Mohammadreza Khorasaninejad', 'Jaewon Oh', 'Alexander Yutong Zhu', 'Charles Roques-Carmes', 'Ishan Mishra'],
    title: 'Meta-lenses for sub-wavelength resolution imaging', kind: 'report', year: 2021,
    venue: 'US patent 11,092,717 B2, filed 2017, granted 2021', url: 'https://patents.google.com/patent/US11092717B2/en', access: 'open',
    reading: 'Description of figures 1 to 3: sizes of the fins, equations 1 and 3, calculated and measured efficiencies', checked: '2026-12-24',
  },
  {
    id: 'gralak-2001-morpho', authors: ['Boris Gralak', 'Gérard Tayeb', 'Stefan Enoch'],
    title: 'Morpho butterflies wings color modeled with lamellar grating theory', kind: 'article', year: 2001,
    venue: 'Optics Express 9(11), 567–578', doi: '10.1364/OE.9.000567', url: 'https://doi.org/10.1364/OE.9.000567', access: 'open',
    reading: 'Whole text, all sizes of the uniform and the tapered scale, figure 6 read from the plot', checked: '2026-12-24',
  },
  {
    id: 'kats-2013-nanometre-coatings', authors: ['Mikhail A. Kats', 'Romain Blanchard', 'Patrice Genevet', 'Federico Capasso'],
    title: 'Nanometre optical coatings based on strong interference effects in highly absorbing media', kind: 'article', year: 2013,
    venue: 'Nature Materials 12, 20–24', doi: '10.1038/nmat3443', url: 'https://doi.org/10.1038/nmat3443', openUrl: 'https://capasso.seas.harvard.edu/sites/g/files/omnuum6306/files/capasso/files/nmat3443.pdf', access: 'paywalled',
    reading: 'Whole text in the copy on the site of the group: thicknesses, measured curves of figure 2 read from the plot, calculated losses', checked: '2026-12-24',
  },
  {
    id: 'kats-2016-thin-absorbers', authors: ['Mikhail A. Kats', 'Federico Capasso'],
    title: 'Optical absorbers based on strong interference in ultra-thin films', kind: 'article', year: 2016,
    venue: 'Laser & Photonics Reviews 10(5), 735–749', doi: '10.1002/lpor.201600098', url: 'https://doi.org/10.1002/lpor.201600098', openUrl: 'https://arxiv.org/abs/1606.05707', access: 'paywalled',
    reading: 'Section on germanium and gold; figure 3 (a) and (b) read from the plot by colour', checked: '2026-12-24',
  },
  {
    id: 'moreau-2002-single-photons', authors: ['Emmanuel Moreau'],
    title: 'Étude d’une source solide monomode de photons uniques constituée par une boîte quantique semi-conductrice dans une microcavité optique', kind: 'thesis', year: 2002,
    venue: 'Doctoral thesis, Laboratoire de photonique et de nanostructures', url: 'https://theses.hal.science/tel-00006244', access: 'open',
    reading: 'Chapter 5: indices and pairs of the pillars, measured qualities and speed-ups; figures read by eye', checked: '2026-12-24',
  },
  {
    id: 'gerard-1998-micropillars', authors: ['J. M. Gérard', 'B. Sermage', 'B. Gayral', 'B. Legrand', 'E. Costard', 'V. Thierry-Mieg'],
    title: 'Enhanced spontaneous emission by quantum boxes in a monolithic optical microcavity', kind: 'article', year: 1998,
    venue: 'Physical Review Letters 81(5), 1110–1113', doi: '10.1103/PhysRevLett.81.1110', url: 'https://doi.org/10.1103/PhysRevLett.81.1110', access: 'paywalled',
    reading: 'Abstract only; its values are quoted from the thesis of Emmanuel Moreau', checked: '2026-12-24',
  },
  {
    id: 'tittl-2014-perfect-absorbers', authors: ['Andreas Tittl', 'Moshe G. Harats', 'Ramon Walter', 'Xinghui Yin', 'Martin Schäferling', 'Na Liu', 'Ronen Rapaport', 'Harald Giessen'],
    title: 'Quantitative angle-resolved small-spot reflectance measurements on plasmonic perfect absorbers: impedance matching and disorder effects', kind: 'article', year: 2014,
    venue: 'ACS Nano 8(10), 10885–10892', doi: '10.1021/nn504708t', url: 'https://doi.org/10.1021/nn504708t', openUrl: 'https://www.pi4.uni-stuttgart.de/publications/files/2014_acsnano_tittl.pdf', access: 'paywalled',
    reading: 'Whole text in the copy on the site of the group: sizes, indices, measured and calculated dip', checked: '2026-12-24',
  },
  {
    id: 'liu-2010-perfect-absorber', authors: ['Na Liu', 'Martin Mesch', 'Thomas Weiss', 'Mario Hentschel', 'Harald Giessen'],
    title: 'Infrared perfect absorber and its application as plasmonic sensor', kind: 'article', year: 2010,
    venue: 'Nano Letters 10(7), 2342–2348', doi: '10.1021/nl9041033', url: 'https://doi.org/10.1021/nl9041033', access: 'paywalled',
    reading: 'Abstract only; the structure on this site is the one of the paper of 2014 by the same group', checked: '2026-12-24',
  },
  {
    id: 'chiappisi-ellipsometry-data', authors: ['Leonardo Chiappisi'],
    title: 'pyEllipsometry: SiO2_130nm_exy.txt', kind: 'dataset', year: 2022,
    venue: 'Scan of an oxide film with a Beaglehole ellipsometer, MIT License, Copyright (c) 2020 leonardo-chiappisi', url: 'https://github.com/leonardo-chiappisi/pyEllipsometry', access: 'open',
    reading: 'All 31 angles; values for the index of silicon as in the program', checked: '2026-12-24',
  },
];
