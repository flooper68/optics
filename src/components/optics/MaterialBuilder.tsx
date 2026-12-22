import { materialLibrary } from "../../lib/optics/material-library";
import { libraryNK } from "../../lib/optics/materials";
import { useEffect, useMemo, useState } from "react";
import { useExperimentDocument } from "../../lib/optics/use-experiment-document";
import { materialPreset } from "../../lib/optics/presets";
import {
  oscillatorEpsilon,
  type OscillatorMaterial,
  type OscillatorTerm,
} from "../../lib/optics/materials";
import { sqrt } from "../../lib/optics/complex";
import { OpticsChart } from "./OpticsChart";
import { ParameterNumber } from "./ParameterNumber";
import { Button, Field, Input } from "../ui/Primitives";
import Select from "../ui/Select";
import {
  downloadText,
  sendExperiment,
  receiveExperiment,
} from "../../lib/optics/handoff";
import { parseDocument } from "../../lib/optics/validation";
export function MaterialBuilder() {
  const editor = useExperimentDocument(materialPreset(), {
      workspaceId: "material-builder",
    }),
    d = editor.document;
  const m = d.materials.find((x) => x.model.kind === "oscillator") as
    OscillatorMaterial | undefined;
  const [selected, select] = useState("oscillator-1"),
    [error, setError] = useState(""),
    [name, setName] = useState("My material"),
    [saved, setSaved] = useState<string[]>([]),
    [view, setView] = useState("epsilon"),
    [overlay, setOverlay] = useState("");
  const refresh = () => {
    try {
      setSaved(
        JSON.parse(localStorage.getItem("optics-user-material-names") ?? "[]"),
      );
    } catch {
      setError(
        "Saved materials are unavailable on this device. JSON export still works.",
      );
    }
  };
  useEffect(() => {
    refresh();
    try {
      const transferred = receiveExperiment("material-builder");
      if (transferred) {
        if (!transferred.materials.some((m) => m.model.kind === "oscillator"))
          throw new Error(
            "Only analytic oscillator models can be edited here; tabulated data is retained as reference data.",
          );
        editor.replace(transferred);
      }
    } catch (e) {
      setError(String(e));
    }
  }, []);
  const term =
    m?.model.terms.find((t) => t.id === selected) ?? m?.model.terms[0];
  const change = (terms: OscillatorTerm[]) => {
    if (m)
      editor.edit((doc) => ({
        ...doc,
        materials: doc.materials.map((x) =>
          x.id === m.id ? { ...m, name, model: { ...m.model, terms } } : x,
        ),
      }));
  };
  const samples = useMemo(
    () =>
      m
        ? Array.from({ length: 301 }, (_, i) => {
            const omega = 0.15e15 + (i / 300) * 5.85e15,
              e = oscillatorEpsilon(m.model, omega);
            return { x: omega / 1e15, e, nk: sqrt(e) };
          })
        : [],
    [m],
  );
  if (!m)
    return (
      <p role="alert">
        Import an experiment containing an oscillator material.
      </p>
    );
  return (
    <>
      <section className="optics-material-editor ui-flow">
        <h2>Oscillator model</h2>
        <div className="ui-cluster">
          <Button disabled={!editor.canUndo} onClick={editor.undo}>
            Undo
          </Button>
          <Button disabled={!editor.canRedo} onClick={editor.redo}>
            Redo
          </Button>
          <Button onClick={editor.reset}>Reset</Button>
          {editor.hasDraft && (
            <Button onClick={editor.restoreDraft}>Restore saved draft</Button>
          )}
        </div>
        <Field label="Material name">
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <ParameterNumber
          label="Background permittivity"
          value={m.model.epsilonInfinity}
          min={0.1}
          max={20}
          step={0.1}
          onChange={(value) =>
            editor.edit((doc) => ({
              ...doc,
              materials: doc.materials.map((x) =>
                x.id === m.id
                  ? { ...m, model: { ...m.model, epsilonInfinity: value } }
                  : x,
              ),
            }))
          }
        />
        <div className="ui-cluster">
          {m.model.terms.map((t, i) => (
            <Button
              key={t.id}
              aria-pressed={term?.id === t.id}
              onClick={() => select(t.id)}
            >
              {t.omega0 === 0 ? "Drude" : "Lorentz"} {i + 1}
              {t.enabled ? "" : " · disabled"}
            </Button>
          ))}
        </div>
        {term && (
          <section
            className="ui-flow ui-flow-fields"
            aria-label="Selected oscillator"
          >
            <h3>Selected term</h3>
            <label>
              <input
                type="checkbox"
                checked={term.enabled}
                onChange={(e) =>
                  change(
                    m.model.terms.map((t) =>
                      t.id === term.id
                        ? { ...t, enabled: e.target.checked }
                        : t,
                    ),
                  )
                }
              />
              Enabled
            </label>
            {(["omega0", "strength", "gamma"] as const).map((key) => (
              <ParameterNumber
                key={key}
                label={
                  key === "omega0"
                    ? "Resonance"
                    : key === "strength"
                      ? "Strength"
                      : "Damping"
                }
                unit={key === "strength" ? "10³⁰ s⁻²" : "10¹⁵ rad/s"}
                value={term[key] / (key === "strength" ? 1e30 : 1e15)}
                min={key === "gamma" ? 0.01 : 0}
                max={key === "strength" ? 50 : 6}
                step={0.01}
                onChange={(v) =>
                  change(
                    m.model.terms.map((t) =>
                      t.id === term.id
                        ? {
                            ...t,
                            [key]: v * (key === "strength" ? 1e30 : 1e15),
                          }
                        : t,
                    ),
                  )
                }
              />
            ))}
            <div className="ui-cluster">
              <Button
                disabled={m.model.terms.length >= 32}
                onClick={() => {
                  const id = "term-" + Date.now();
                  change([...m.model.terms, { ...term, id }]);
                  select(id);
                }}
              >
                Duplicate term
              </Button>
              <Button
                onClick={() => {
                  change(m.model.terms.filter((t) => t.id !== term.id));
                  select(m.model.terms.find((t) => t.id !== term.id)?.id ?? "");
                }}
              >
                Remove term
              </Button>
            </div>
          </section>
        )}
        <div className="ui-cluster">
          <Button
            disabled={m.model.terms.length >= 32}
            onClick={() => {
              const id = "term-" + Date.now();
              change([
                ...m.model.terms,
                {
                  id,
                  enabled: true,
                  strength: 1e30,
                  omega0: 4e15,
                  gamma: 0.3e15,
                },
              ]);
              select(id);
            }}
          >
            Add Lorentz term
          </Button>
          <Button
            disabled={m.model.terms.some((t) => t.omega0 === 0)}
            onClick={() => {
              const id = "drude-" + Date.now();
              change([
                ...m.model.terms,
                { id, enabled: true, strength: 1e30, omega0: 0, gamma: 0.3e15 },
              ]);
              select(id);
            }}
          >
            Add Drude term
          </Button>
        </div>
        <p>
          Terms add linearly. Positive damping and nonnegative strength keep the
          supported model passive. No fitting or effective-medium mixing is
          performed.
        </p>
      </section>
      <section className="optics-results ui-flow">
        <h2>Combined material response</h2>
        <Field label="Reference dataset overlay">
          {(props) => (
            <Select
              {...props}
              value={overlay}
              onChange={(e) => setOverlay(e.target.value)}
            >
              <option value="">No reference overlay</option>
              {materialLibrary.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {overlay && (
          <p>
            The reference is shown only inside its source range. This comparison
            does not fit the model or imply agreement.
          </p>
        )}
        <Field label="Spectrum representation">
          {(props) => (
            <Select
              {...props}
              value={view}
              onChange={(e) => setView(e.target.value)}
            >
              <option value="epsilon">Permittivity</option>
              <option value="nk">n / k</option>
            </Select>
          )}
        </Field>
        <OpticsChart
          title="Sum of enabled terms and background"
          xLabel="Angular frequency (10¹⁵ rad/s)"
          yLabel="Dimensionless"
          series={[
            ...["Real", "Imaginary"].map((name, i) => ({
              name,
              points: samples.map((s) => ({
                x: s.x,
                y: (view === "epsilon" ? s.e : s.nk)[i ? "im" : "re"],
              })),
            })),
            ...(overlay
              ? [
                  {
                    name: "Reference " + (view === "epsilon" ? "ε₁" : "n"),
                    points: samples.map((s) => {
                      try {
                        const nk = libraryNK(
                          materialLibrary.find((m) => m.id === overlay)!,
                          ((2 * Math.PI * 299792458) / (s.x * 1e15)) * 1e9,
                        );
                        return {
                          x: s.x,
                          y:
                            view === "nk"
                              ? nk.n
                              : nk.k === null
                                ? NaN
                                : nk.n * nk.n - nk.k * nk.k,
                        };
                      } catch {
                        return { x: s.x, y: NaN };
                      }
                    }),
                  },
                ]
              : []),
          ]}
        />
        <OpticsChart
          title="Individual imaginary susceptibility contributions"
          xLabel="Angular frequency (10¹⁵ rad/s)"
          yLabel="Im χ"
          series={m.model.terms
            .filter((t) => t.enabled)
            .map((t, i) => ({
              name: `Term ${i + 1}`,
              points: samples.map((s) => ({
                x: s.x,
                y: oscillatorEpsilon(
                  { kind: "oscillator", epsilonInfinity: 0, terms: [t] },
                  s.x * 1e15,
                ).im,
              })),
            }))}
        />
        <div className="ui-cluster">
          <Button
            onClick={() => {
              try {
                if (!name.trim()) throw new Error("Give the material a name.");
                const copy = structuredClone(d);
                copy.name = name;
                copy.materials = copy.materials.map((x) =>
                  x.id === m.id ? { ...x, name } : x,
                );
                localStorage.setItem(
                  "optics-user-material:" + name,
                  JSON.stringify(copy),
                );
                const names = [...new Set([...saved, name])];
                localStorage.setItem(
                  "optics-user-material-names",
                  JSON.stringify(names),
                );
                setSaved(names);
                setError("");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Save material on this device
          </Button>
          <Button
            onClick={() =>
              downloadText("material-model.json", editor.exportJSON())
            }
          >
            Export model JSON
          </Button>
          <Button
            onClick={() =>
              downloadText(
                "material-samples.csv",
                "# sampled output; not model parameters\nomega_rad_s,epsilon_re,epsilon_im\n" +
                  samples
                    .map((s) => [s.x * 1e15, s.e.re, s.e.im].join(","))
                    .join("\n"),
                "text/csv",
              )
            }
          >
            Export sampled CSV
          </Button>
          <Button
            onClick={() => {
              try {
                sendExperiment(d, "layer-stack");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Use in Layer-Stack Builder
          </Button>
          <Button
            onClick={() => {
              try {
                sendExperiment(d, "thin-film");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Use in thin film
          </Button>
        </div>
        {saved.length > 0 && (
          <Field label="Saved materials">
            {(props) => (
              <Select
                {...props}
                value=""
                onChange={(e) => {
                  try {
                    editor.replace(
                      parseDocument(
                        localStorage.getItem(
                          "optics-user-material:" + e.target.value,
                        ) ?? "",
                      ),
                    );
                    setName(e.target.value);
                    setError("");
                  } catch (e) {
                    setError(String(e));
                  }
                }}
              >
                <option value="" disabled>
                  Load a saved material
                </option>
                {saved.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Import model JSON">
          {(props) => (
            <Input
              {...props}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const doc = parseDocument(await f.text());
                  if (!doc.materials.some((m) => m.model.kind === "oscillator"))
                    throw new Error(
                      "No supported oscillator material in this document.",
                    );
                  editor.replace(doc);
                  setError("");
                } catch (e) {
                  setError(String(e));
                }
              }}
            />
          )}
        </Field>
        {(error || editor.error) && <p role="alert">{error || editor.error}</p>}
        {editor.storageMessage && <p role="status">{editor.storageMessage}</p>}
      </section>
    </>
  );
}
