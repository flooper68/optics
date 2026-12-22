import { useDeferredValue, useEffect, useMemo, useState, useRef } from "react";
import { texComplex, texNumber } from "../../lib/optics/complex";
import { Tex } from "../ui/Tex";
import { ExperimentWorkspace } from "./ExperimentWorkspace";
import { ParameterInspector } from "./ParameterInspector";
import { ParameterNumber } from "./ParameterNumber";
import { PlanarFieldVolume } from "./PlanarFieldVolume";
import { OpticsChart } from "./OpticsChart";
import { Dialog } from "../ui/Overlays";
import { Icon } from "../ui/Icon";
import { Cluster, MetricList } from "../ui/Layout";
import { Button, Field, Input } from "../ui/Primitives";
import Select from "../ui/Select";
import { useExperimentDocument } from "../../lib/optics/use-experiment-document";
import {
  uniformStackStructure,
  STACK_DISPLAY_UNIT_NM,
  layerSelectionId,
} from "../../lib/optics/structure-view";
import { MatrixInspector } from "./MatrixInspector";
import { cavityPreset, rebuildCavity } from "../../lib/optics/cavity";
import { BlochBands } from "./BlochBands";
import { braggPreset, rebuildRepeat } from "../../lib/optics/repeated-stack";
import { materialLibrary } from "../../lib/optics/material-library";
import {
  atDefaultAngle,
  filmPreset,
  matrixPreset,
} from "../../lib/optics/presets";
import { solvePlanar } from "../../lib/optics/planar-stack";
import { planarVolume } from "../../lib/optics/field-volume";
import {
  radiansToDegrees,
  degreesToRadians,
  type ExperimentDocument,
} from "../../lib/optics/document";
import { parseDocument } from "../../lib/optics/validation";
import { downloadText, receiveExperiment } from "../../lib/optics/handoff";
import { sqrt } from "../../lib/optics/complex";
import { materialAtWavelength } from "../../lib/optics/materials";
import "../../styles/optics-foundations.css";
export function PlanarExperiment({
  mode = "thin-film",
}: {
  mode?:
    | "thin-film"
    | "matrix-methods"
    | "layer-stack"
    | "bragg-mirrors"
    | "cavities";
}) {
  const isStack = mode === "layer-stack",
    isBragg = mode === "bragg-mirrors",
    isCavity = mode === "cavities";
  // Normal incidence hides polarization and angle effects. Cavities use a smaller
  // angle so the shifted resonance (about 535 nm at 20°) stays in the default scan.
  const defaultAngle = isCavity ? 20 : 30;
  const makePreset = isCavity
    ? cavityPreset
    : isBragg
      ? braggPreset
      : mode === "matrix-methods"
        ? matrixPreset
        : filmPreset;
  const examples = (
    isCavity
      ? ["defect", "fabry-perot", "asymmetric"]
      : isBragg
        ? ["high-contrast", "low-contrast", "detuned"]
        : mode === "matrix-methods"
          ? ["glass-film", "ar-coating", "ill-conditioned"]
          : // The index-matched glass film has a flat spectrum; open on visible fringes.
            ["fabry-perot", "ar-coating", "glass-film"]
  ).map((id) => atDefaultAngle(makePreset(id), defaultAngle));
  const editor = useExperimentDocument(examples[0], { workspaceId: mode }),
    d = editor.document;
  const [selected, select] = useState(
      isCavity ? "layer:spacer" : isBragg ? "layer:pair-0-a" : "layer:film",
    ),
    [error, setError] = useState(""),
    [rows, setRows] = useState<
      { x: number; R: number; T: number; A: number }[]
    >([]),
    [pending, setPending] = useState(false),
    [cancelled, setCancelled] = useState(false),
    [run, setRun] = useState(0);
  const activeWorker = useRef<Worker | null>(null);
  const cancelActive = useRef<() => void>(() => {});
  const axis = d.study.kind === "parameter-sweep" ? d.study.axis : "wavelength";
  const sweep = useMemo(
    () =>
      d.study.kind === "wavelength-sweep"
        ? {
            start: d.study.startNm,
            end: d.study.endNm,
            samples: d.study.samples,
          }
        : d.study.kind === "parameter-sweep"
          ? { start: d.study.start, end: d.study.end, samples: d.study.samples }
          : { start: 400, end: 900, samples: 101 },
    [d.study],
  );
  const setSweep = (change: (s: typeof sweep) => typeof sweep) => {
    const next = change(sweep);
    editor.edit((doc) => ({
      ...doc,
      study:
        axis === "wavelength"
          ? {
              kind: "wavelength-sweep",
              startNm: next.start,
              endNm: next.end,
              samples: next.samples,
            }
          : { kind: "parameter-sweep", axis, ...next },
    }));
  };
  const [transparentChoice, setTransparentChoice] = useState(false);

  useEffect(() => {
    try {
      const doc = receiveExperiment(mode);
      if (doc) {
        if (isBragg && !doc.model.repeat)
          throw new Error(
            "This page needs an AB repeat definition; use the Layer-Stack Builder to create one.",
          );
        if (isCavity && !doc.model.cavity)
          throw new Error("This page needs a cavity definition.");
        if (
          mode === "thin-film"
            ? doc.model.layers.length !== 1
            : doc.model.layers.length >
              (isStack || isBragg || isCavity ? 100 : 8)
        )
          throw new Error(
            "Thin-film handoff requires exactly one finite layer.",
          );
        editor.replace(doc);
      }
    } catch (e) {
      setError(String(e));
    }
  }, []);
  // Solutions, the field volume and sweeps follow a deferred copy of the document,
  // so editor controls stay responsive while React renders results in the background.
  const results = useDeferredValue(d);
  const result = useMemo(() => {
    try {
      return { value: solvePlanar(results), error: "" };
    } catch (e) {
      return { value: null, error: String(e) };
    }
  }, [results]);
  const r = result.value;
  const volume = useMemo(
    () =>
      r
        ? planarVolume(
            r.field,
            results.excitation.wavelengthNm,
            r.thickness,
            r.n0,
            r.eRef,
            [
              {
                kind: "incident",
                label: "Incident",
                power: 1,
                direction: [
                  Math.sin(results.excitation.incidenceAngleRad),
                  0,
                  Math.cos(results.excitation.incidenceAngleRad),
                ],
              },
              {
                kind: "reflection",
                label: "Reflected",
                power: r.R,
                direction: [
                  Math.sin(results.excitation.incidenceAngleRad),
                  0,
                  -Math.cos(results.excitation.incidenceAngleRad),
                ],
              },
              ...(r.q.at(-1)!.re > 0
                ? [
                    {
                      kind: "transmission" as const,
                      label: "Transmitted",
                      power: r.T,
                      direction: [
                        r.kx / Math.sqrt(r.eps.at(-1)!.re),
                        0,
                        r.q.at(-1)!.re / Math.sqrt(r.eps.at(-1)!.re),
                      ] as [number, number, number],
                    },
                  ]
                : []),
            ],
          )
        : null,
    [r, results],
  );
  useEffect(() => {
    setRows([]);
    setPending(true);
    setCancelled(false);
    let worker: Worker | undefined,
      dead = false;
    const timer = setTimeout(() => {
      try {
        worker = new Worker(
          new URL("../../lib/optics/planar-stack.worker.ts", import.meta.url),
          { type: "module" },
        );
        activeWorker.current = worker;
        worker.onmessage = ({ data }) => {
          if (dead) return;
          setPending(false);
          if (data.error) setError(data.error);
          else {
            setRows(data.rows);
            setError("");
          }
          worker?.terminate();
        };
        worker.onerror = () => {
          if (!dead) {
            setPending(false);
            setError("Sweep worker failed. Retry with fewer samples.");
          }
          worker?.terminate();
        };
        worker.postMessage({
          jobId: run,
          inputRevision: editor.revision,
          document: results,
          axis,
          ...sweep,
        });
      } catch (e) {
        setError(String(e));
        setPending(false);
      }
    }, 120);
    const cleanup = () => {
      dead = true;
      clearTimeout(timer);
      worker?.terminate();
      activeWorker.current = null;
    };
    cancelActive.current = cleanup;
    return cleanup;
  }, [results, axis, sweep, run]);
  const regions = [
    {
      id: "incident",
      name: "Incident medium",
      materialId: d.model.incidentMaterialId,
    },
    ...d.model.layers.map((l) => ({ ...l, id: layerSelectionId(l.id) })),
    { id: "exit", name: "Exit medium", materialId: d.model.exitMaterialId },
  ];
  const region = regions.find((x) => x.id === selected) ?? regions[0],
    layer = d.model.layers.find((l) => layerSelectionId(l.id) === region.id),
    m = d.materials.find((m) => m.id === region.materialId)!;
  const epsilon = materialAtWavelength(m, d.excitation.wavelengthNm),
    nk = sqrt(epsilon);
  const updateN = (n: number) =>
    editor.edit(
      (doc) =>
        rebuildCavity(
          rebuildRepeat({
            ...doc,
            materials: doc.materials.map((x) =>
              x.id === m.id
                ? {
                    ...x,
                    model: {
                      kind: "constant-permittivity",
                      epsilon: { re: n * n, im: 0 },
                    },
                  }
                : x,
            ),
          }),
        ),
      m.id,
    );
  const importDoc = (doc: ExperimentDocument) => {
    if (
      mode === "thin-film"
        ? doc.model.layers.length !== 1
        : doc.model.layers.length > (isStack || isBragg || isCavity ? 100 : 8)
    )
      throw new Error(
        "This focused page accepts exactly one finite layer. Use the Layer-Stack Builder for multiple layers.",
      );
    editor.replace(doc);
  };
  return (
    <>
      <ExperimentWorkspace
        title={
          isCavity
            ? "Optical cavity editor"
            : isBragg
              ? "Bragg-mirror editor"
              : isStack
                ? "Layer-Stack Builder"
                : mode === "matrix-methods"
                  ? "Matrix-method editor"
                  : "Thin-film editor"
        }
        exampleId={d.selectedExample?.id ?? null}
        examples={examples.map((x) => x.selectedExample!)}
        onExample={(id) =>
          editor.replace(atDefaultAngle(makePreset(id), defaultAngle))
        }
        onReset={editor.reset}
        onUndo={editor.undo}
        onRedo={editor.redo}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        structure={{
          layers: uniformStackStructure(d),
          displayUnitNm: STACK_DISPLAY_UNIT_NM,
          incidenceAngleDeg: radiansToDegrees(d.excitation.incidenceAngleRad),
          selectionId: region.id,
          onSelect: select,
        }}
        inspector={
          <ParameterInspector
            title={region.name}
            description={
              <p>
                {m.name}.{" "}
                {layer
                  ? "A uniform finite slab; its two interfaces interfere."
                  : "A transparent semi-infinite boundary medium."}
              </p>
            }
          >
            {layer && !isBragg && !isCavity && (
              <ParameterNumber
                label="Thickness"
                unit="nm"
                value={layer.thicknessNm}
                min={0}
                max={100000}
                step={1}
                onChange={(value) =>
                  editor.edit(
                    (doc) => ({
                      ...doc,
                      model: {
                        ...doc.model,
                        layers: doc.model.layers.map((l) =>
                          l.id === layer.id ? { ...l, thicknessNm: value } : l,
                        ),
                      },
                    }),
                    layer.id,
                  )
                }
              />
            )}
            {isCavity && d.model.cavity && (
              <>
                {(
                  [
                    "leftPairs",
                    "rightPairs",
                    "spacerThicknessNm",
                    "aThicknessNm",
                    "bThicknessNm",
                  ] as const
                ).map((key) => (
                  <ParameterNumber
                    key={key}
                    label={
                      {
                        leftPairs: "Left mirror pairs",
                        rightPairs: "Right mirror pairs",
                        spacerThicknessNm: "Spacer thickness",
                        aThicknessNm: "Mirror A thickness",
                        bThicknessNm: "Mirror B thickness",
                      }[key]
                    }
                    unit={key.includes("Pairs") ? "" : "nm"}
                    value={d.model.cavity![key]}
                    min={0}
                    max={key.includes("Pairs") ? 24 : 2000}
                    step={1}
                    onChange={(value) =>
                      editor.edit((doc) =>
                        rebuildCavity({
                          ...doc,
                          model: {
                            ...doc.model,
                            cavity: { ...doc.model.cavity!, [key]: value },
                          },
                        }),
                      )
                    }
                  />
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={d.model.cavity.withSpacer}
                    onChange={(e) =>
                      editor.edit((doc) =>
                        rebuildCavity({
                          ...doc,
                          model: {
                            ...doc.model,
                            cavity: {
                              ...doc.model.cavity!,
                              withSpacer: e.target.checked,
                            },
                          },
                        }),
                      )
                    }
                  />
                  Include cavity spacer (disable to compare the same mirrors
                  without it)
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={d.model.cavity.reverse}
                    onChange={(e) =>
                      editor.edit((doc) =>
                        rebuildCavity({
                          ...doc,
                          model: {
                            ...doc.model,
                            cavity: {
                              ...doc.model.cavity!,
                              reverse: e.target.checked,
                            },
                          },
                        }),
                      )
                    }
                  />
                  Reverse mirror termination
                </label>
              </>
            )}
            {isBragg && d.model.repeat && (
              <>
                <ParameterNumber
                  label="AB pair count"
                  value={d.model.repeat.pairs}
                  min={1}
                  max={50}
                  step={1}
                  onChange={(pairs) =>
                    editor.edit((doc) =>
                      rebuildRepeat({
                        ...doc,
                        model: {
                          ...doc.model,
                          repeat: { ...doc.model.repeat!, pairs },
                        },
                      }),
                    )
                  }
                />
                <label>
                  <input
                    type="checkbox"
                    checked={d.model.repeat.quarterWave}
                    onChange={(e) =>
                      editor.edit((doc) =>
                        rebuildRepeat({
                          ...doc,
                          model: {
                            ...doc.model,
                            repeat: {
                              ...doc.model.repeat!,
                              quarterWave: e.target.checked,
                            },
                          },
                        }),
                      )
                    }
                  />
                  Quarter-wave design at normal incidence
                </label>
                <ParameterNumber
                  label="Design wavelength"
                  unit="nm"
                  value={d.model.repeat.designWavelengthNm}
                  min={300}
                  max={2000}
                  step={1}
                  onChange={(designWavelengthNm) =>
                    editor.edit((doc) =>
                      rebuildRepeat({
                        ...doc,
                        model: {
                          ...doc.model,
                          repeat: { ...doc.model.repeat!, designWavelengthNm },
                        },
                      }),
                    )
                  }
                />
                {(["aThicknessNm", "bThicknessNm"] as const).map((key) => (
                  <ParameterNumber
                    key={key}
                    disabled={d.model.repeat!.quarterWave}
                    label={
                      key === "aThicknessNm" ? "A thickness" : "B thickness"
                    }
                    unit="nm"
                    value={d.model.repeat![key]}
                    min={0}
                    max={1000}
                    step={1}
                    onChange={(value) =>
                      editor.edit((doc) =>
                        rebuildRepeat({
                          ...doc,
                          model: {
                            ...doc.model,
                            repeat: { ...doc.model.repeat!, [key]: value },
                          },
                        }),
                      )
                    }
                  />
                ))}
                <label>
                  <input
                    type="checkbox"
                    checked={d.model.repeat.reverse}
                    onChange={(e) =>
                      editor.edit((doc) =>
                        rebuildRepeat({
                          ...doc,
                          model: {
                            ...doc.model,
                            repeat: {
                              ...doc.model.repeat!,
                              reverse: e.target.checked,
                            },
                          },
                        }),
                      )
                    }
                  />
                  Reverse the unit-cell order (BA)
                </label>
              </>
            )}
            <ParameterNumber
              disabled={
                m.model.kind !== "constant-permittivity" || epsilon.im !== 0
              }
              label="Refractive index"
              value={nk.re}
              min={0.1}
              max={5}
              step={0.01}
              onChange={updateN}
            />
            {(isStack || mode === "matrix-methods") && (
              <div className="ui-cluster">
                <Button
                  disabled={
                    d.model.layers.length >=
                    (isStack || isBragg || isCavity ? 100 : 8)
                  }
                  onClick={() => {
                    const id = "film-" + Date.now();
                    editor.edit((doc) => ({
                      ...doc,
                      model: {
                        ...doc.model,
                        layers: [
                          ...doc.model.layers,
                          {
                            id,
                            name: "Additional layer",
                            materialId:
                              doc.model.layers[0]?.materialId ??
                              doc.model.incidentMaterialId,
                            thicknessNm: 100,
                          },
                        ],
                      },
                    }));
                    select(layerSelectionId(id));
                  }}
                >
                  Add layer
                </Button>
                {layer && (
                  <>
                    <Button
                      disabled={!isStack && d.model.layers.length === 1}
                      onClick={() => {
                        editor.edit((doc) => ({
                          ...doc,
                          model: {
                            ...doc.model,
                            layers: doc.model.layers.filter(
                              (l) => l.id !== layer.id,
                            ),
                          },
                        }));
                        select("incident");
                      }}
                    >
                      Remove layer
                    </Button>
                    <Button
                      disabled={
                        d.model.layers.length >=
                        (isStack || isBragg || isCavity ? 100 : 8)
                      }
                      onClick={() => {
                        const id = "copy-" + Date.now();
                        editor.edit((doc) => ({
                          ...doc,
                          model: {
                            ...doc.model,
                            layers: [
                              ...doc.model.layers,
                              { ...layer, id, name: layer.name + " copy" },
                            ],
                          },
                        }));
                        select(layerSelectionId(id));
                      }}
                    >
                      Duplicate layer
                    </Button>
                    <Button
                      disabled={
                        d.model.layers.indexOf(layer) ===
                        d.model.layers.length - 1
                      }
                      onClick={() =>
                        editor.edit((doc) => {
                          const layers = [...doc.model.layers],
                            i = layers.findIndex((l) => l.id === layer.id);
                          [layers[i], layers[i + 1]] = [
                            layers[i + 1],
                            layers[i],
                          ];
                          return { ...doc, model: { ...doc.model, layers } };
                        })
                      }
                    >
                      Move layer down
                    </Button>
                    <Button
                      disabled={d.model.layers.indexOf(layer) === 0}
                      onClick={() =>
                        editor.edit((doc) => {
                          const layers = [...doc.model.layers],
                            i = layers.findIndex((l) => l.id === layer.id);
                          [layers[i - 1], layers[i]] = [
                            layers[i],
                            layers[i - 1],
                          ];
                          return { ...doc, model: { ...doc.model, layers } };
                        })
                      }
                    >
                      Move layer up
                    </Button>
                  </>
                )}
              </div>
            )}
            <p>
              <Tex
                tex={String.raw`k = ${texNumber(nk.im.toPrecision(4))},\quad \varepsilon = ${texComplex({ re: epsilon.re, im: epsilon.im })}`}
              />
              .{" "}
              {m.model.kind === "constant-permittivity"
                ? "Constant optical response; not measured data."
                : "Dispersive material evaluated at the operating wavelength. Its model and provenance are preserved."}
            </p>
            {(isStack || isCavity) && layer && (
              <>
                <Field label="Layer material">
                  {(props) => (
                    <Select
                      {...props}
                      value={layer.materialId}
                      onChange={(e) => {
                        const source =
                          d.materials.find((m) => m.id === e.target.value) ??
                          materialLibrary.find((m) => m.id === e.target.value);
                        if (!source) return;
                        const chosen = structuredClone(source);
                        if (
                          chosen.model.kind === "sellmeier" &&
                          !chosen.model.assumeTransparent
                        ) {
                          if (!transparentChoice) {
                            setError(
                              "Select the explicit transparent-band assumption to use this n-only dataset.",
                            );
                            return;
                          }
                          chosen.model.assumeTransparent = true;
                        }
                        editor.edit((doc) => {
                          const next = {
                            ...doc,
                            materials: doc.materials.some(
                              (m) => m.id === chosen.id,
                            )
                              ? doc.materials
                              : [...doc.materials, chosen],
                            model: {
                              ...doc.model,
                              layers: doc.model.layers.map((l) =>
                                l.id === layer.id
                                  ? { ...l, materialId: chosen.id }
                                  : l,
                              ),
                            },
                          };
                          if (next.model.cavity)
                            next.model.cavity = {
                              ...next.model.cavity,
                              [layer.id === "spacer"
                                ? "spacerMaterialId"
                                : layer.id.endsWith("-a")
                                  ? "aMaterialId"
                                  : "bMaterialId"]: chosen.id,
                            };
                          return rebuildCavity(next);
                        });
                      }}
                    >
                      {[
                        ...d.materials,
                        ...materialLibrary.filter(
                          (m) => !d.materials.some((x) => x.id === m.id),
                        ),
                      ].map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <label>
                  <input
                    type="checkbox"
                    checked={transparentChoice}
                    onChange={(e) => setTransparentChoice(e.target.checked)}
                  />
                  Allow an explicit <Tex tex="k = 0" /> transparent-band
                  approximation for n-only source data
                </label>
              </>
            )}
            <Dialog
              size="wide"
              title={`Material dispersion · ${m.name}`}
              description={`Relative permittivity across the valid range, ${m.validity.wavelengthMinNm}–${m.validity.wavelengthMaxNm} nm.`}
              trigger={
                <Button className="optics-detail-button">
                  <Icon name="chart" />
                  Material dispersion
                </Button>
              }
            >
              <OpticsChart
                title="Material dispersion"
                xLabel="Wavelength (nm)"
                yLabel="Relative permittivity"
                series={["Real ε", "Imaginary ε"].map((name, i) => ({
                  name,
                  points: Array.from({ length: 101 }, (_, j) => {
                    const x =
                      m.validity.wavelengthMinNm +
                      (j / 100) *
                        (m.validity.wavelengthMaxNm -
                          m.validity.wavelengthMinNm);
                    try {
                      return {
                        x,
                        y: materialAtWavelength(m, x)[i ? "im" : "re"],
                      };
                    } catch {
                      return { x, y: NaN };
                    }
                  }),
                }))}
              />
            </Dialog>
            <p>
              Operating wavelength: {d.excitation.wavelengthNm} nm.{" "}
              {m.provenance.kind === "source" ? (
                <>
                  <a href={m.provenance.url}>{m.provenance.title}</a>.{" "}
                  {m.provenance.notes}
                </>
              ) : (
                m.provenance.description
              )}{" "}
              Editing a material changes every layer that references it.
            </p>
          </ParameterInspector>
        }
        illumination={
          <ParameterInspector title="Illumination">
            <ParameterNumber
              label="Wavelength"
              unit="nm"
              value={d.excitation.wavelengthNm}
              min={200}
              max={2000}
              step={1}
              onChange={(value) =>
                editor.edit(
                  (doc) => ({
                    ...doc,
                    excitation: { ...doc.excitation, wavelengthNm: value },
                  }),
                  "wavelength",
                )
              }
            />
            <ParameterNumber
              label="Incidence angle"
              unit="°"
              value={radiansToDegrees(d.excitation.incidenceAngleRad)}
              min={0}
              max={89}
              step={0.1}
              onChange={(value) =>
                editor.edit(
                  (doc) => ({
                    ...doc,
                    excitation: {
                      ...doc.excitation,
                      incidenceAngleRad: degreesToRadians(value),
                    },
                  }),
                  "angle",
                )
              }
            />
            <Field label="Polarization">
              {(props) => (
                <Select
                  {...props}
                  value={d.excitation.polarization}
                  onChange={(e) =>
                    editor.edit((doc) => ({
                      ...doc,
                      excitation: {
                        ...doc.excitation,
                        polarization: e.target.value as "TE" | "TM",
                      },
                    }))
                  }
                >
                  <option value="TE">TE</option>
                  <option value="TM">TM</option>
                </Select>
              )}
            </Field>
          </ParameterInspector>
        }
        calculation={
          <ParameterInspector title="Sweep">
            <Field label="Sweep parameter">
              {(props) => (
                <Select
                  {...props}
                  value={axis}
                  onChange={(e) => {
                    const a = e.target.value as typeof axis;
                    editor.edit((doc) => ({
                      ...doc,
                      study:
                        a === "wavelength"
                          ? {
                              kind: "wavelength-sweep",
                              startNm: 400,
                              endNm: 900,
                              samples: 101,
                            }
                          : {
                              kind: "parameter-sweep",
                              axis: a,
                              start: 0,
                              end: a === "angle" ? 89 : 1000,
                              samples: 101,
                            },
                    }));
                  }}
                >
                  <option value="wavelength">Wavelength (nm)</option>
                  <option value="angle">Angle (°)</option>
                  <option
                    value="thickness"
                    disabled={isBragg || isCavity || !d.model.layers.length}
                  >
                    First layer thickness (nm)
                  </option>
                </Select>
              )}
            </Field>
            {(["start", "end", "samples"] as const).map((key) => (
              <ParameterNumber
                key={key}
                label={
                  key === "samples"
                    ? "Sweep samples"
                    : key === "start"
                      ? "Sweep start"
                      : "Sweep end"
                }
                value={sweep[key]}
                min={key === "samples" ? 2 : axis === "wavelength" ? 1 : 0}
                max={key === "samples" ? 1001 : axis === "angle" ? 89 : 10000}
                step={1}
                onChange={(value) => setSweep((s) => ({ ...s, [key]: value }))}
              />
            ))}
            <Button onClick={() => setRun((n) => n + 1)}>
              Recalculate sweep
            </Button>
          </ParameterInspector>
        }
        fileControls={
          <>
            <Button
              onClick={() => downloadText(mode + ".json", editor.exportJSON())}
            >
              Export JSON
            </Button>
            <Field label="Import experiment">
              {(props) => (
                <Input
                  {...props}
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f)
                      try {
                        importDoc(parseDocument(await f.text()));
                        setError("");
                      } catch (e) {
                        setError(String(e));
                      }
                  }}
                />
              )}
            </Field>
            {editor.hasDraft && (
              <Button onClick={editor.restoreDraft}>Restore saved draft</Button>
            )}
          </>
        }
        status={`Stable scattering solution · revision ${editor.revision}`}
        error={editor.error || result.error}
        defaultResult={mode === "matrix-methods" ? "matrices" : "spectrum"}
        results={
          r
            ? [
                ...(volume
                  ? [
                      {
                        id: "volume",
                        label: "Field volume",
                        content: <PlanarFieldVolume volume={volume} />,
                      },
                    ]
                  : []),
                {
                  id: "power",
                  label: "Power summary",
                  content: (
                    <>
                      <MetricList
                        aria-label="Calculated power"
                        items={(["R", "T", "A"] as const).map((key) => ({
                          label:
                            key === "R"
                              ? "Reflected R"
                              : key === "T"
                                ? "Transmitted T"
                                : "Absorptance A",
                          value: `${(Math.abs(r[key]) < 1e-12 ? 0 : r[key] * 100).toFixed(5)}%`,
                        }))}
                      />
                      <p className="ui-caption">
                        <Tex tex="A = 1 - R - T" /> is a residual, not an
                        independent conservation test. Magnitudes below{" "}
                        <Tex tex="10^{-12}" /> are displayed as zero; CSV
                        retains the raw values. Powers are normalized to
                        incident normal flux.
                      </p>
                    </>
                  ),
                },
                ...(mode === "matrix-methods"
                  ? [
                      {
                        id: "matrices",
                        label: "Matrices",
                        content: (
                          <MatrixInspector
                            document={d}
                            selection={region.id}
                            onSelect={select}
                          />
                        ),
                      },
                    ]
                  : []),
                ...(isBragg
                  ? [
                      {
                        id: "bloch",
                        label: "Bloch bands",
                        content: <BlochBands document={d} />,
                      },
                    ]
                  : []),
                ...(isCavity
                  ? [
                      {
                        id: "resonance",
                        label: "Resonance",
                        content: (
                          <section className="optics-method ui-flow">
                            <h2>Resolve the resonance</h2>
                            <p>
                              Use the operating wavelength to place a narrow
                              scan. Linewidth and Q are not estimated here: a
                              coarse grid can miss a resonance entirely.
                            </p>
                            <Cluster>
                              <Button
                                onClick={() =>
                                  editor.edit((doc) => ({
                                    ...doc,
                                    study: {
                                      kind: "wavelength-sweep",
                                      startNm: Math.max(
                                        1,
                                        doc.excitation.wavelengthNm - 2,
                                      ),
                                      endNm: doc.excitation.wavelengthNm + 2,
                                      samples: 1001,
                                    },
                                  }))
                                }
                              >
                                Refine ±2 nm around operating wavelength
                              </Button>
                            </Cluster>
                          </section>
                        ),
                      },
                    ]
                  : []),
                {
                  id: "spectrum",
                  label: "Parameter dependence",
                  content: (
                    <>
                      {pending && (
                        <Cluster>
                          <Button
                            onClick={() => {
                              cancelActive.current();
                              setPending(false);
                              setCancelled(true);
                            }}
                          >
                            Cancel sweep
                          </Button>
                        </Cluster>
                      )}
                      {cancelled && (
                        <p role="status">
                          Sweep cancelled. Change a parameter or recalculate to
                          start again.
                        </p>
                      )}
                      {pending ? <p role="status">Calculating sweep…</p> : null}
                      {error && <p role="alert">{error}</p>}
                      {rows.length > 0 && (
                        <>
                          <OpticsChart
                            title="Optical response"
                            xLabel={
                              axis === "angle"
                                ? "Angle (°)"
                                : axis === "thickness"
                                  ? "Film thickness (nm)"
                                  : "Wavelength (nm)"
                            }
                            yLabel="Power fraction"
                            yDomain={[0, 1]}
                            series={["R", "T", "A"].map((name) => ({
                              name,
                              points: rows.map((p) => ({
                                x: p.x,
                                y: p[name as "R"],
                              })),
                            }))}
                          />
                          <Cluster>
                            <Button
                              onClick={() =>
                                downloadText(
                                  "planar-spectrum.csv",
                                  "# solver=planar-scattering-v1; inputRevision=" +
                                    editor.revision +
                                    "; axis=" +
                                    axis +
                                    "; units=nm,rad; document=" +
                                    JSON.stringify(d) +
                                    "\nx,R,T,A\n" +
                                    rows
                                      .map((p) =>
                                        [p.x, p.R, p.T, p.A].join(","),
                                      )
                                      .join("\n"),
                                  "text/csv",
                                )
                              }
                            >
                              Export spectrum CSV
                            </Button>
                          </Cluster>
                        </>
                      )}
                    </>
                  ),
                },
                {
                  id: "depth",
                  label: "Depth profile",
                  content: (
                    <OpticsChart
                      title="Depth field profile"
                      xLabel="Depth z (nm)"
                      yLabel="|E|² / |Eref|²"
                      series={[
                        {
                          name: "Electric field",
                          points: Array.from({ length: 201 }, (_, i) => {
                            const z =
                              -results.excitation.wavelengthNm / 4 +
                              (i / 200) *
                                (r.thickness +
                                  results.excitation.wavelengthNm / 2);
                            return {
                              x: z,
                              y:
                                r
                                  .field(z)
                                  .e.reduce(
                                    (sum, e) => sum + e.re * e.re + e.im * e.im,
                                    0,
                                  ) / r.eRef,
                            };
                          }),
                        },
                      ]}
                    />
                  ),
                },
              ]
            : []
        }
      />
      {editor.storageMessage && <p role="status">{editor.storageMessage}</p>}
    </>
  );
}
