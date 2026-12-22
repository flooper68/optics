import { useMemo, useState } from "react";
import { Tex } from "../ui/Tex";
import { useExperimentDocument } from "../../lib/optics/use-experiment-document";
import { materialPreset } from "../../lib/optics/presets";
import {
  oscillatorEpsilon,
  omegaToWavelength,
  HBAR_EV_S,
  type OscillatorMaterial,
} from "../../lib/optics/materials";
import { sqrt } from "../../lib/optics/complex";
import { OpticsChart } from "./OpticsChart";
import { ParameterNumber } from "./ParameterNumber";
import { ParameterInspector } from "./ParameterInspector";
import { Button, Field } from "../ui/Primitives";
import Select from "../ui/Select";
import { downloadText, sendExperiment } from "../../lib/optics/handoff";
export function MaterialExperiment() {
  const editor = useExperimentDocument(materialPreset(), {
      workspaceId: "material-models",
    }),
    d = editor.document,
    m = d.materials.find((m) => m.id === "film") as OscillatorMaterial;
  const [axis, setAxis] = useState("frequency"),
    [view, setView] = useState("epsilon"),
    [log, setLog] = useState(false),
    [error, setError] = useState("");
  const term = m.model.terms[0];
  const change = (key: "strength" | "omega0" | "gamma", value: number) =>
    editor.edit(
      (doc) => ({
        ...doc,
        materials: doc.materials.map((x) =>
          x.id === m.id
            ? {
                ...m,
                model: { ...m.model, terms: [{ ...term, [key]: value }] },
              }
            : x,
        ),
      }),
      key,
    );
  const samples = useMemo(
    () =>
      Array.from({ length: 401 }, (_, i) => {
        const omega = 0.1e15 + (i / 400) * 5.9e15,
          e = oscillatorEpsilon(m.model, omega),
          nk = sqrt(e),
          x =
            axis === "wavelength"
              ? omegaToWavelength(omega)
              : axis === "energy"
                ? omega * HBAR_EV_S
                : omega / (2 * Math.PI * 1e12);
        return { x: log ? Math.log10(x) : x, omega, e, nk };
      }).sort((a, b) => a.x - b.x),
    [m, axis, log],
  );
  const label =
    axis === "frequency"
      ? "Frequency (THz)"
      : axis === "energy"
        ? "Photon energy (eV)"
        : "Vacuum wavelength (nm)";
  const omega = 3e15,
    response = oscillatorEpsilon({ ...m.model, epsilonInfinity: 0 }, omega),
    amplitude = Math.hypot(response.re, response.im),
    phase = Math.atan2(response.im, response.re);
  return (
    <>
      <section className="optics-material-editor ui-flow">
        <div className="ui-cluster">
          <Field label="Example">
            {(props) => (
              <Select
                {...props}
                value={d.selectedExample?.id ?? ""}
                onChange={(e) => editor.replace(materialPreset(e.target.value))}
              >
                <option value="" disabled>
                  Custom configuration
                </option>
                <option value="lorentz">Lorentz bound oscillator</option>
                <option value="drude">Drude free carriers</option>
              </Select>
            )}
          </Field>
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
        <ParameterInspector
          title="Material response"
          description="A passive, scalar oscillator model. Resonance and damping use angular frequency, not ordinary frequency."
        >
          <ParameterNumber
            label="Background permittivity"
            value={m.model.epsilonInfinity}
            min={0.1}
            max={20}
            step={0.1}
            onChange={(value) =>
              editor.edit(
                (doc) => ({
                  ...doc,
                  materials: doc.materials.map((x) =>
                    x.id === m.id
                      ? { ...m, model: { ...m.model, epsilonInfinity: value } }
                      : x,
                  ),
                }),
                "background",
              )
            }
          />
          <ParameterNumber
            label="Resonance angular frequency"
            unit="10¹⁵ rad/s"
            value={term.omega0 / 1e15}
            min={0}
            max={6}
            step={0.05}
            hint="Zero is the free-carrier Drude term."
            onChange={(v) => change("omega0", v * 1e15)}
          />
          <ParameterNumber
            label="Oscillator strength"
            unit="10³⁰ s⁻²"
            value={term.strength / 1e30}
            min={0}
            max={50}
            step={0.1}
            onChange={(v) => change("strength", v * 1e30)}
          />
          <ParameterNumber
            label="Damping"
            unit="10¹⁵ rad/s"
            value={term.gamma / 1e15}
            min={0.01}
            max={3}
            step={0.01}
            onChange={(v) => change("gamma", v * 1e15)}
          />
        </ParameterInspector>
      </section>
      <section className="optics-results ui-flow">
        <h2>Material spectrum</h2>
        <div className="ui-cluster">
          <Field label="Spectral axis">
            {(props) => (
              <Select
                {...props}
                value={axis}
                onChange={(e) => setAxis(e.target.value)}
              >
                <option value="frequency">Frequency</option>
                <option value="energy">Photon energy</option>
                <option value="wavelength">Wavelength</option>
              </Select>
            )}
          </Field>
          <Field label="Response view">
            {(props) => (
              <Select
                {...props}
                value={view}
                onChange={(e) => setView(e.target.value)}
              >
                <option value="epsilon">Permittivity ε₁ / ε₂</option>
                <option value="nk">Refractive index n / k</option>
              </Select>
            )}
          </Field>
          <label>
            <input
              type="checkbox"
              checked={log}
              onChange={(e) => setLog(e.target.checked)}
            />
            Logarithmic spectral axis
          </label>
        </div>
        <OpticsChart
          title="Passive optical response"
          xLabel={log ? "log₁₀ " + label : label}
          yLabel="Dimensionless"
          series={(view === "epsilon" ? ["ε₁", "ε₂"] : ["n", "k"]).map(
            (name, i) => ({
              name,
              points: samples.map((s) => ({
                x: s.x,
                y: (view === "epsilon" ? s.e : s.nk)[i ? "im" : "re"],
              })),
            }),
          )}
        />
        <h2>Driven response</h2>
        <p>
          At <Tex tex={String.raw`\omega = 3\times 10^{15}\,\mathrm{rad/s}`} />,
          susceptibility amplitude is {amplitude.toPrecision(5)} and response
          phase lag is {((phase * 180) / Math.PI).toFixed(2)}°. The curves below
          show one monochromatic cycle, each normalized to its own amplitude.
          They are not a pulse-propagation simulation.
        </p>
        <OpticsChart
          title="Drive and normalized polarization response"
          xLabel="Cycle phase (rad)"
          yLabel="Normalized amplitude"
          series={[
            {
              name: "Drive",
              points: Array.from({ length: 101 }, (_, i) => ({
                x: (i / 100) * 2 * Math.PI,
                y: Math.cos((i / 100) * 2 * Math.PI),
              })),
            },
            {
              name: "Response",
              points: Array.from({ length: 101 }, (_, i) => ({
                x: (i / 100) * 2 * Math.PI,
                y: amplitude ? Math.cos((i / 100) * 2 * Math.PI - phase) : 0,
              })),
            },
          ]}
        />
        <div className="ui-cluster">
          <Button
            onClick={() => {
              try {
                sendExperiment(d, "material-builder");
              } catch (e) {
                setError(String(e));
              }
            }}
          >
            Open in Material Builder
          </Button>
          <Button
            onClick={() =>
              downloadText(
                "material-spectrum.csv",
                "# analytic model=" +
                  JSON.stringify(m) +
                  "\nomega_rad_s,epsilon_re,epsilon_im,n,k\n" +
                  samples
                    .map((s) =>
                      [s.omega, s.e.re, s.e.im, s.nk.re, s.nk.im].join(","),
                    )
                    .join("\n"),
                "text/csv",
              )
            }
          >
            Export spectrum CSV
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
        {error && <p role="alert">{error}</p>}
        {editor.error && <p role="alert">{editor.error}</p>}
        {editor.storageMessage && <p role="status">{editor.storageMessage}</p>}
      </section>
    </>
  );
}
