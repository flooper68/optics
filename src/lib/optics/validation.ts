import { rebuildCavity } from "./cavity";
import { DOCUMENT_UNITS, type ExperimentDocument } from "./document";

export class DocumentValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(issues.join("\n"));
    this.name = "DocumentValidationError";
  }
}

/** Strict validation: reject unsupported fields rather than lose physics on import/export. */
export function validateDocument(input: unknown): ExperimentDocument {
  const issues: string[] = [];
  const fail = (path: string, message: string) => {
    issues.push(`${path}: ${message}`);
  };
  const object = (
    value: unknown,
    path: string,
    keys: string[],
  ): Record<string, unknown> => {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    ) {
      fail(path, "expected a plain object.");
      return {};
    }
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record))
      if (!keys.includes(key)) fail(`${path}.${key}`, "unsupported field.");
    return record;
  };
  const text = (value: unknown, path: string) => {
    if (typeof value !== "string" || !value.trim())
      fail(path, "expected nonempty text.");
  };
  const number = (
    value: unknown,
    path: string,
    min = -Infinity,
    max = Infinity,
  ) => {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    )
      fail(path, `expected a finite number in [${min}, ${max}].`);
  };
  const array = (value: unknown, path: string): unknown[] => {
    if (!Array.isArray(value)) {
      fail(path, "expected an array.");
      return [];
    }
    return value;
  };
  const literal = (value: unknown, expected: unknown, path: string) => {
    if (value !== expected) fail(path, `expected ${expected}.`);
  };
  const provenance = (value: unknown, path: string) => {
    const kind = (value as { kind?: unknown } | null)?.kind;
    const p = object(
      value,
      path,
      kind === "ideal"
        ? ["kind", "description"]
        : ["kind", "title", "authors", "url", "revision", "licence", "notes"],
    );
    if (kind === "ideal") text(p.description, `${path}.description`);
    else if (kind === "source") {
      for (const key of ["title", "url", "revision", "licence", "notes"])
        text(p[key], `${path}.${key}`);
      const authors = array(p.authors, `${path}.authors`);
      if (!authors.length)
        fail(`${path}.authors`, "identify the source authors or organization.");
      authors.forEach((author, i) => text(author, `${path}.authors[${i}]`));
      try {
        if (!["https:", "http:"].includes(new URL(String(p.url)).protocol))
          throw new Error();
      } catch {
        fail(`${path}.url`, "expected an HTTP(S) source URL.");
      }
    } else fail(`${path}.kind`, "unsupported provenance; use ideal or source.");
  };
  const d = object(input, "document", [
    "schemaVersion",
    "id",
    "name",
    "units",
    "provenance",
    "selectedExample",
    "materials",
    "model",
    "excitation",
    "study",
  ]);
  if (d.schemaVersion !== 1)
    throw new DocumentValidationError([
      "schemaVersion: unsupported document version; this editor reads version 1.",
    ]);
  text(d.id, "id");
  text(d.name, "name");
  provenance(d.provenance, "provenance");
  const units = object(d.units, "units", Object.keys(DOCUMENT_UNITS));
  for (const [key, value] of Object.entries(DOCUMENT_UNITS))
    literal(units[key], value, `units.${key}`);
  if (d.selectedExample !== null) {
    const example = object(d.selectedExample, "selectedExample", [
      "id",
      "name",
    ]);
    text(example.id, "selectedExample.id");
    text(example.name, "selectedExample.name");
  }
  const materials = array(d.materials, "materials");
  if (!materials.length)
    fail("materials", "at least one embedded material is required.");
  const ids = new Set<unknown>();
  const ranges: { id: unknown; min: unknown; max: unknown }[] = [];
  const exterior = new Set<unknown>();
  materials.forEach((value, i) => {
    const path = `materials[${i}]`;
    const m = object(value, path, [
      "id",
      "name",
      "model",
      "validity",
      "provenance",
    ]);
    text(m.id, `${path}.id`);
    text(m.name, `${path}.name`);
    if (ids.has(m.id)) fail(`${path}.id`, "duplicate material ID.");
    ids.add(m.id);
    provenance(m.provenance, `${path}.provenance`);
    const kind = (m.model as { kind?: unknown } | null)?.kind;
    if (kind === "tabulated-nk") {
      const model = object(m.model, `${path}.model`, [
        "kind",
        "samples",
        "interpolation",
      ]);
      literal(model.interpolation, "linear-nk", path + ".interpolation");
      const rows = array(model.samples, path + ".samples");
      if (rows.length < 2 || rows.length > 10000)
        fail(path, "use 2–10000 source knots.");
      let previous = 0;
      rows.forEach((value, j) => {
        const row = array(value, path + ".samples[" + j + "]");
        if (row.length !== 3)
          fail(path, "source knots must contain wavelength, n and k.");
        row.forEach((v, k) =>
          number(
            v,
            path + ".samples[" + j + "][" + k + "]",
            k === 0 ? Number.MIN_VALUE : 0,
          ),
        );
        if (Number(row[0]) <= previous)
          fail(path, "source knots must be strictly increasing.");
        previous = Number(row[0]);
      });
    } else if (kind === "sellmeier") {
      const model = object(m.model, `${path}.model`, [
        "kind",
        "coefficients",
        "assumeTransparent",
      ]);
      const coefficients = array(model.coefficients, path + ".coefficients");
      if (coefficients.length < 3 || coefficients.length % 2 !== 1)
        fail(
          path,
          "Sellmeier coefficients require constant plus coefficient/resonance pairs.",
        );
      coefficients.forEach((v, i) =>
        number(v, path + ".coefficients[" + i + "]"),
      );
      if (typeof model.assumeTransparent !== "boolean")
        fail(path, "explicit transparent-band assumption flag required.");
    } else if (kind === "oscillator") {
      const model = object(m.model, `${path}.model`, [
        "kind",
        "epsilonInfinity",
        "terms",
      ]);
      number(
        model.epsilonInfinity,
        `${path}.model.epsilonInfinity`,
        Number.MIN_VALUE,
      );
      const termIds = new Set<unknown>();
      const terms = array(model.terms, `${path}.model.terms`);
      if (terms.length > 32) fail(path, "at most 32 oscillators.");
      terms.forEach((value, j) => {
        const tp = `${path}.model.terms[${j}]`,
          term = object(value, tp, [
            "id",
            "enabled",
            "strength",
            "omega0",
            "gamma",
          ]);
        text(term.id, tp + ".id");
        if (termIds.has(term.id)) fail(tp, "duplicate term ID.");
        termIds.add(term.id);
        if (typeof term.enabled !== "boolean")
          fail(tp, "enabled must be boolean.");
        number(term.strength, tp + ".strength", 0, 1e36);
        number(term.omega0, tp + ".omega0", 0, 1e18);
        number(term.gamma, tp + ".gamma", Number.MIN_VALUE, 1e18);
      });
    } else {
      const model = object(m.model, `${path}.model`, ["kind", "epsilon"]);
      literal(model.kind, "constant-permittivity", `${path}.model.kind`);
      const epsilon = object(model.epsilon, `${path}.model.epsilon`, [
        "re",
        "im",
      ]);
      number(epsilon.re, `${path}.model.epsilon.re`);
      number(epsilon.im, `${path}.model.epsilon.im`, 0);
      if (typeof epsilon.re === "number" && epsilon.re > 0 && epsilon.im === 0)
        exterior.add(m.id);
    }
    const validity = object(m.validity, `${path}.validity`, [
      "wavelengthMinNm",
      "wavelengthMaxNm",
    ]);
    number(
      validity.wavelengthMinNm,
      `${path}.validity.wavelengthMinNm`,
      Number.MIN_VALUE,
    );
    number(
      validity.wavelengthMaxNm,
      `${path}.validity.wavelengthMaxNm`,
      Number.MIN_VALUE,
    );
    if (Number(validity.wavelengthMinNm) > Number(validity.wavelengthMaxNm))
      fail(`${path}.validity`, "minimum exceeds maximum.");
    ranges.push({
      id: m.id,
      min: validity.wavelengthMinNm,
      max: validity.wavelengthMaxNm,
    });
  });
  const model = object(d.model, "model", [
    "kind",
    "incidentMaterialId",
    "exitMaterialId",
    "layers",
    "repeat",
    "cavity",
  ]);
  literal(model.kind, "uniform-stack", "model.kind");
  const used = new Set<unknown>();
  const reference = (id: unknown, path: string) => {
    text(id, path);
    used.add(id);
    if (!ids.has(id)) fail(path, `unknown material reference ${String(id)}.`);
  };
  for (const key of ["incidentMaterialId", "exitMaterialId"]) {
    reference(model[key], `model.${key}`);
    if (ids.has(model[key]) && !exterior.has(model[key]))
      fail(
        `model.${key}`,
        "exterior medium must have positive real permittivity and zero loss.",
      );
  }
  const layerIds = new Set<unknown>();
  array(model.layers, "model.layers").forEach((value, i) => {
    const path = `model.layers[${i}]`;
    const layer = object(value, path, [
      "id",
      "name",
      "materialId",
      "thicknessNm",
    ]);
    text(layer.id, `${path}.id`);
    text(layer.name, `${path}.name`);
    if (layerIds.has(layer.id)) fail(`${path}.id`, "duplicate layer ID.");
    layerIds.add(layer.id);
    reference(layer.materialId, `${path}.materialId`);
    number(layer.thicknessNm, `${path}.thicknessNm`, 0);
  });
  if (model.cavity !== undefined) {
    const p = object(model.cavity, "model.cavity", [
      "aMaterialId",
      "bMaterialId",
      "spacerMaterialId",
      "aThicknessNm",
      "bThicknessNm",
      "spacerThicknessNm",
      "leftPairs",
      "rightPairs",
      "withSpacer",
      "reverse",
    ]);
    for (const key of ["aMaterialId", "bMaterialId", "spacerMaterialId"])
      reference(p[key], "cavity." + key);
    for (const key of ["aThicknessNm", "bThicknessNm", "spacerThicknessNm"])
      number(p[key], "cavity." + key, 0);
    for (const key of ["leftPairs", "rightPairs"]) {
      number(p[key], "cavity." + key, 0, 24);
      if (!Number.isInteger(p[key])) fail("cavity." + key, "expected integer");
    }
    for (const key of ["withSpacer", "reverse"])
      if (typeof p[key] !== "boolean")
        fail("cavity." + key, "expected boolean");
    if (model.repeat !== undefined)
      fail("model", "a cavity and a repeat cannot both define the stack");
  }
  if (model.repeat !== undefined) {
    const p = object(model.repeat, "model.repeat", [
      "aMaterialId",
      "bMaterialId",
      "aThicknessNm",
      "bThicknessNm",
      "pairs",
      "designWavelengthNm",
      "quarterWave",
      "reverse",
    ]);
    reference(p.aMaterialId, "repeat.aMaterialId");
    reference(p.bMaterialId, "repeat.bMaterialId");
    number(p.aThicknessNm, "repeat.aThicknessNm", 0);
    number(p.bThicknessNm, "repeat.bThicknessNm", 0);
    number(p.pairs, "repeat.pairs", 1, 50);
    if (!Number.isInteger(p.pairs)) fail("repeat.pairs", "expected integer");
    number(p.designWavelengthNm, "repeat.designWavelengthNm", 1);
    for (const key of ["quarterWave", "reverse"])
      if (typeof p[key] !== "boolean")
        fail("repeat." + key, "expected boolean");
    const layers = Array.isArray(model.layers)
      ? (model.layers as Record<string, unknown>[])
      : [];
    if (layers.length !== Number(p.pairs) * 2)
      fail("repeat", "expanded layer count does not match pair count");
    layers.forEach((l, i) => {
      const a = (i % 2 === 0) !== Boolean(p.reverse);
      if (
        l.materialId !== p[a ? "aMaterialId" : "bMaterialId"] ||
        l.thicknessNm !== p[a ? "aThicknessNm" : "bThicknessNm"]
      )
        fail("repeat", "expanded layers differ from the repeat definition");
    });
  }
  const excitation = object(d.excitation, "excitation", [
    "wavelengthNm",
    "incidenceAngleRad",
    "polarization",
  ]);
  number(excitation.wavelengthNm, "excitation.wavelengthNm", Number.MIN_VALUE);
  number(
    excitation.incidenceAngleRad,
    "excitation.incidenceAngleRad",
    0,
    Math.PI / 2,
  );
  if (excitation.incidenceAngleRad === Math.PI / 2)
    fail(
      "excitation.incidenceAngleRad",
      "grazing incidence is unsupported; use an angle below π/2.",
    );
  if (!["TE", "TM"].includes(String(excitation.polarization)))
    fail("excitation.polarization", "expected TE or TM.");
  const kind = (d.study as { kind?: unknown } | null)?.kind;
  const study = object(
    d.study,
    "study",
    kind === "single-point"
      ? ["kind"]
      : kind === "parameter-sweep"
        ? ["kind", "axis", "start", "end", "samples"]
        : ["kind", "startNm", "endNm", "samples"],
  );
  const wavelengths = [excitation.wavelengthNm];
  if (study.kind === "parameter-sweep") {
    if (!["angle", "thickness"].includes(String(study.axis)))
      fail("study.axis", "unsupported sweep parameter.");
    number(study.start, "study.start", 0);
    number(study.end, "study.end", 0, study.axis === "angle" ? 89.9 : 1e6);
    if (Number(study.end) <= Number(study.start))
      fail("study", "end must exceed start.");
    number(study.samples, "study.samples", 2, 1001);
    if (!Number.isInteger(study.samples))
      fail("study.samples", "expected an integer.");
  } else if (study.kind === "wavelength-sweep") {
    number(study.startNm, "study.startNm", Number.MIN_VALUE);
    number(study.endNm, "study.endNm", Number.MIN_VALUE);
    if (Number(study.endNm) <= Number(study.startNm))
      fail("study", "sweep end must exceed start.");
    number(study.samples, "study.samples", 2, 10001);
    if (!Number.isInteger(study.samples))
      fail("study.samples", "expected an integer.");
    wavelengths.push(study.startNm, study.endNm);
  } else literal(study.kind, "single-point", "study.kind");
  for (const range of ranges.filter((range) => used.has(range.id))) {
    if (
      wavelengths.some(
        (wavelength) =>
          Number(wavelength) < Number(range.min) ||
          Number(wavelength) > Number(range.max),
      )
    )
      fail(
        "wavelength",
        `outside material ${String(range.id)} validity range.`,
      );
  }
  if (issues.length) throw new DocumentValidationError(issues);
  // Return an owned JSON copy; callers cannot mutate a saved history entry through their input.
  const owned = JSON.parse(JSON.stringify(input)) as ExperimentDocument;
  for (const m of owned.materials) {
    if (
      used.has(m.id) &&
      m.model.kind === "sellmeier" &&
      !m.model.assumeTransparent
    )
      throw new DocumentValidationError([
        "Material " +
          m.name +
          ": source has no k data; explicitly choose a transparent-band model before simulation.",
      ]);
  }
  if (owned.model.cavity) {
    const expected = rebuildCavity(owned).model.layers;
    const shape = (layers: typeof expected) =>
      layers.map((l) => [l.id, l.materialId, l.thicknessNm]);
    if (
      JSON.stringify(shape(expected)) !==
      JSON.stringify(shape(owned.model.layers))
    )
      throw new DocumentValidationError([
        "cavity: expanded layers differ from the saved cavity definition.",
      ]);
  }
  return owned;
}

export function parseDocument(json: string): ExperimentDocument {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new DocumentValidationError(["Import: invalid JSON."]);
  }
  return validateDocument(value);
}

export function serializeDocument(document: ExperimentDocument): string {
  return JSON.stringify(validateDocument(document), null, 2) + "\n";
}
