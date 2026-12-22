/** The thesis and paper shown on the grating pages. Checked against the university thesis record
 * and the publisher-supplied Crossref record. */
export const opticsResearch = {
  thesis: {
    title: 'Modeling of passive and active optical periodic structures',
    author: 'Přemysl Ciompa',
    year: 2018,
    institution: 'VŠB – Technical University of Ostrava',
    recordUrl: 'https://dspace.vsb.cz/items/4b421c14-3b3a-4bf6-bfc6-35225595dbbf',
    /** Unchanged copy of the university PDF; the university serves its own copy as a download only. */
    pdfUrl: 'https://flooper.me/research/ciompa-2018-optical-periodic-structures-thesis.pdf',
    downloadUrl: 'https://dspace.vsb.cz/server/api/core/bitstreams/552feaa1-5dcc-45be-afe8-d9cc79fd8ca0/content',
    pages: 92,
    sizeLabel: '13.4 MB',
  },
  article: {
    title: 'Incoherent phenomena in anisotropic periodic structures: from modeling to experimental demonstration',
    authors: ['K. Postava', 'P. Ciompa', 'T. Kohut', 'M. Drong', 'R. Ješko', 'H. Jaffrès', 'T. Fördös', 'L. Kotačka', 'H.-J. Drouhin'],
    year: 2024,
    journal: 'Optics Express',
    citation: '32(16), 27822–27834 (2024)',
    doi: '10.1364/OE.499025',
    recordUrl: 'https://doi.org/10.1364/OE.499025',
    pdfUrl: 'https://opg.optica.org/viewmedia.cfm?URI=oe-32-16-27822&seq=0',
    dataUrl: 'https://doi.org/10.5281/zenodo.10987303',
    licenseUrl: 'https://opg.optica.org/content/library/portal/item/license_v2#VOR-OA',
  },
} as const;
