import { useMemo, useState } from "react";
import { Tex } from "../ui/Tex";
import {
  materialLibrary,
  materialFilm,
} from "../../lib/optics/material-library";
import {
  libraryNK,
  type SellmeierMaterial,
  type TabulatedMaterial,
} from "../../lib/optics/materials";
import { OpticsChart } from "./OpticsChart";
import { Button, Field, Input } from "../ui/Primitives";
import Select from "../ui/Select";
import { downloadText, sendExperiment } from "../../lib/optics/handoff";
export function MaterialLibrary() {
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState([materialLibrary[0].id]),
    [transparent, setTransparent] = useState(false),
    [view, setView] = useState("n"),
    [error, setError] = useState("");
  const entries = selected.map((id) =>
      materialLibrary.find((m) => m.id === id)!,
    ),
    primary = entries[0];
  const lo = Math.max(...entries.map((m) => m.validity.wavelengthMinNm)),
    hi = Math.min(...entries.map((m) => m.validity.wavelengthMaxNm));
  const series = useMemo(
    () =>
      entries.map((m) => ({
        name: m.name,
        points: Array.from({ length: 301 }, (_, i) => {
          const x = lo + ((hi - lo) * i) / 300,
            nk = libraryNK(m, x);
          return {
            x,
            y:
              view === "n"
                ? nk.n
                : view === "k"
                  ? (nk.k ?? NaN)
                  : nk.k === null
                    ? NaN
                    : view === "epsilon-re"
                      ? nk.n * nk.n - nk.k * nk.k
                      : 2 * nk.n * nk.k,
          };
        }),
      })),
    [selected, view],
  );
  const useMaterial = (destination: string) => {
    try {
      if (!primary) return;
      let material: SellmeierMaterial | TabulatedMaterial =
        structuredClone(primary);
      if (material.model.kind === "sellmeier") {
        if (!transparent)
          throw new Error(
            "Choose the transparent-band model explicitly; the source does not supply k.",
          );
        material = {
          ...material,
          model: { ...material.model, assumeTransparent: true },
          provenance:
            material.provenance.kind === "source"
              ? {
                  ...material.provenance,
                  notes:
                    material.provenance.notes +
                    " User explicitly selected k=0 as a transparent-band approximation.",
                }
              : material.provenance,
        };
      }
      sendExperiment(materialFilm(material), destination);
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <>
      <section className="optics-material-editor ui-flow">
        <h2>Choose source datasets</h2>
        <Field label="Search materials">
          {(props) => (
            <Input
              {...props}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Name, source author or material"
            />
          )}
        </Field>
        <p>
          Select up to three datasets. The first selected entry is used for
          handoff.
        </p>
        <div className="ui-cluster">
          {materialLibrary
            .filter((m) =>
              (
                m.name +
                " " +
                (m.provenance.kind === "source"
                  ? m.provenance.authors.join(" ")
                  : "")
              )
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((m) => (
              <label key={m.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(m.id)}
                  disabled={!selected.includes(m.id) && selected.length >= 3}
                  onChange={(e) => {
                    setSelected((s) =>
                      e.target.checked
                        ? [...s, m.id]
                        : s.filter((id) => id !== m.id),
                    );
                    setTransparent(false);
                  }}
                />
                {m.name}
              </label>
            ))}
        </div>
      </section>
      {primary ? (
        <section className="optics-results ui-flow">
          <h2>Optical constants</h2>
          <Field label="Optical quantity">
            {(props) => (
              <Select
                {...props}
                value={view}
                onChange={(e) => setView(e.target.value)}
              >
                <option value="n">Refractive index n</option>
                <option value="k">Extinction coefficient k</option>
                <option value="epsilon-re">Real permittivity</option>
                <option value="epsilon-im">Imaginary permittivity</option>
              </Select>
            )}
          </Field>
          {hi > lo ? (
            <>
              <p>
                Comparison uses the common source range {lo.toPrecision(5)}–
                {hi.toPrecision(5)} nm. Curves interpolate n and k linearly
                between original knots; formulas are evaluated directly. No
                extrapolation.
              </p>
              <OpticsChart
                title="Selected material data"
                xLabel="Vacuum wavelength (nm)"
                yLabel={view}
                series={series}
              />
            </>
          ) : (
            <p>No common valid spectral range.</p>
          )}
          {entries.some((m) => m.model.kind === "sellmeier") && (
            <p>
              Silica supplies n only. Missing k and derived complex permittivity
              are unavailable in this comparison; they are not filled with zero.
            </p>
          )}
          {primary.model.kind === "sellmeier" && (
            <label>
              <input
                type="checkbox"
                checked={transparent}
                onChange={(e) => setTransparent(e.target.checked)}
              />
              Use a transparent-band model (<Tex tex="k = 0" />) for this
              simulation. This is an explicit approximation, not measured loss
              data.
            </label>
          )}
          <div className="ui-cluster">
            <Button
              disabled={primary.model.kind === "sellmeier" && !transparent}
              onClick={() => useMaterial("thin-film")}
            >
              Use first selection in thin film
            </Button>
            <Button
              disabled={primary.model.kind === "sellmeier" && !transparent}
              onClick={() => useMaterial("layer-stack")}
            >
              Use first selection in Layer-Stack Builder
            </Button>
            <Button
              onClick={() =>
                downloadText(
                  primary.id + ".json",
                  JSON.stringify(primary, null, 2),
                )
              }
            >
              Export source material
            </Button>
          </div>
          {error && <p role="alert">{error}</p>}
          <h2>Source records</h2>
          {entries.map((m) => (
            <article className="optics-method ui-flow" key={m.id}>
              <h3>{m.name}</h3>
              <p>
                {m.provenance.kind === "source" && (
                  <>
                    {m.provenance.authors.join(", ")}.{" "}
                    <a href={m.provenance.url}>{m.provenance.title}</a>.{" "}
                    {m.provenance.notes}
                  </>
                )}
              </p>
              <p>
                Valid range: {m.validity.wavelengthMinNm}–
                {m.validity.wavelengthMaxNm} nm.{" "}
                <a href={"/optics-material-sources/" + m.id + ".yml"}>
                  Original dataset file
                </a>
                .{" "}
                {m.provenance.kind === "source" && (
                  <>
                    Database revision: <code>{m.provenance.revision}</code>.
                    License: {m.provenance.licence}.
                  </>
                )}
              </p>
            </article>
          ))}
        </section>
      ) : (
        <p>Select at least one dataset.</p>
      )}
      <section className="optics-method ui-flow">
        <h2>Legacy research tables</h2>
        <p>
          The original thesis/paper dispersion tables remain available in the{" "}
          <a href="/experiments/rcwa-incoherent/">coherence experiment</a>, with
          their existing source attribution and unsupported negative-loss
          regions. They are not silently repaired or relabelled as the curated
          datasets above. Tensor/anisotropic data imports are not supported by
          these scalar builders.
        </p>
      </section>
    </>
  );
}
