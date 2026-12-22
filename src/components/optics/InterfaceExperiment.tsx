import { useDeferredValue, useMemo, useState } from "react";
import { Tex } from "../ui/Tex";
import { ExperimentWorkspace } from "./ExperimentWorkspace";
import { ParameterInspector } from "./ParameterInspector";
import { ParameterNumber } from "./ParameterNumber";
import { OpticsChart } from "./OpticsChart";
import { Button, Field, Input } from "../ui/Primitives";
import { Figure, MetricList } from "../ui/Layout";
import Select from "../ui/Select";
import { useExperimentDocument } from "../../lib/optics/use-experiment-document";
import {
  uniformStackStructure,
  STACK_DISPLAY_UNIT_NM,
} from "../../lib/optics/structure-view";
import { atDefaultAngle, interfacePreset } from "../../lib/optics/presets";
import { PlanarFieldVolume } from "./PlanarFieldVolume";
import { planarVolume } from "../../lib/optics/field-volume";
import { interfaceField, fresnel } from "../../lib/optics/fresnel";
import { texComplex } from "../../lib/optics/complex";
import { radiansToDegrees, degreesToRadians } from "../../lib/optics/document";
import { materialAtWavelength } from "../../lib/optics/materials";
import { parseDocument } from "../../lib/optics/validation";
import "../../styles/optics-foundations.css";
// Air/glass opens at 45°; Brewster and total internal reflection keep their angles.
const example = (id: string) => atDefaultAngle(interfacePreset(id), 45);
const examples = ["air-glass", "brewster", "tir"].map(example);
const indices = (d: ReturnType<typeof interfacePreset>) =>
  [d.model.incidentMaterialId, d.model.exitMaterialId].map((id) =>
    Math.sqrt(
      materialAtWavelength(
        d.materials.find((m) => m.id === id)!,
        d.excitation.wavelengthNm,
      ).re,
    ),
  ) as [number, number];
export function InterfaceExperiment() {
  const editor = useExperimentDocument(examples[0], {
      workspaceId: "interface",
    }),
    d = editor.document;
  const [selected, select] = useState("exit"),
    [fileError, setFileError] = useState("");
  const [n1, n2] = indices(d);
  const result = fresnel(
    n1,
    n2,
    d.excitation.incidenceAngleRad,
    d.excitation.polarization,
  );
  // The field volume follows a deferred copy of the document so inputs stay responsive.
  const deferred = useDeferredValue(d);
  const volume = useMemo(() => {
    const d = deferred,
      [n1, n2] = indices(d),
      result = fresnel(
        n1,
        n2,
        d.excitation.incidenceAngleRad,
        d.excitation.polarization,
      );
    return planarVolume(
      (z) =>
        interfaceField(
          n1,
          n2,
          d.excitation.incidenceAngleRad,
          d.excitation.polarization,
          d.excitation.wavelengthNm,
          z,
        ),
      d.excitation.wavelengthNm,
      0,
      n1,
      d.excitation.polarization === "TE"
        ? 1
        : 1 / Math.cos(d.excitation.incidenceAngleRad) ** 2,
      [
        {
          kind: "incident",
          label: "Incident",
          power: 1,
          direction: [
            Math.sin(d.excitation.incidenceAngleRad),
            0,
            Math.cos(d.excitation.incidenceAngleRad),
          ],
        },
        {
          kind: "reflection",
          label: "Reflected",
          power: result.R,
          direction: [
            Math.sin(d.excitation.incidenceAngleRad),
            0,
            -Math.cos(d.excitation.incidenceAngleRad),
          ],
        },
        ...(result.transmittedAngleRad !== null
          ? [
              {
                kind: "transmission" as const,
                label: "Transmitted",
                power: result.T,
                direction: [
                  Math.sin(result.transmittedAngleRad),
                  0,
                  Math.cos(result.transmittedAngleRad),
                ] as [number, number, number],
              },
            ]
          : []),
      ],
    );
  }, [deferred]);
  const curves = useMemo(
    () =>
      ["R", "T"].map((name) => ({
        name,
        points: Array.from({ length: 180 }, (_, i) => ({
          x: i / 2,
          y: fresnel(
            n1,
            n2,
            degreesToRadians(i / 2),
            d.excitation.polarization,
          )[name as "R" | "T"],
        })),
      })),
    [n1, n2, d.excitation.polarization],
  );
  const materialId =
    selected === "incident"
      ? d.model.incidentMaterialId
      : d.model.exitMaterialId;
  const files = (
    <>
      <Button
        onClick={() => {
          const url = URL.createObjectURL(
            new Blob([editor.exportJSON()], { type: "application/json" }),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = "interface.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }}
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
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                const next = parseDocument(await file.text());
                if (
                  next.model.layers.length ||
                  next.materials.some(
                    (m) =>
                      m.model.kind !== "constant-permittivity" ||
                      m.model.epsilon.im !== 0 ||
                      m.model.epsilon.re <= 0,
                  )
                )
                  throw new Error(
                    "This page accepts two positive-index, lossless media with no finite layers.",
                  );
                editor.replace(next);
                setFileError("");
              } catch (error) {
                setFileError(String(error));
              }
            }}
          />
        )}
      </Field>
      {editor.hasDraft && (
        <Button onClick={editor.restoreDraft}>Restore saved draft</Button>
      )}
    </>
  );
  return (
    <>
      <ExperimentWorkspace
        title="Light at an interface"
        exampleId={d.selectedExample?.id ?? null}
        examples={examples.map((e) => e.selectedExample!)}
        onExample={(id) => editor.replace(example(id))}
        onReset={editor.reset}
        onUndo={editor.undo}
        onRedo={editor.redo}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        structure={{
          layers: uniformStackStructure(d),
          displayUnitNm: STACK_DISPLAY_UNIT_NM,
          incidenceAngleDeg: radiansToDegrees(d.excitation.incidenceAngleRad),
          selectionId: selected,
          onSelect: select,
        }}
        inspector={
          <ParameterInspector
            title={selected === "incident" ? "Incident medium" : "Exit medium"}
            description="An ideal homogeneous, lossless half-space. The index is constant with wavelength; this is not measured glass data."
          >
            <ParameterNumber
              label="Refractive index"
              value={selected === "incident" ? n1 : n2}
              min={0.1}
              max={5}
              step={0.01}
              onChange={(n) =>
                editor.edit(
                  (doc) => ({
                    ...doc,
                    materials: doc.materials.map((m) =>
                      m.id === materialId
                        ? {
                            ...m,
                            model: {
                              kind: "constant-permittivity",
                              epsilon: { re: n * n, im: 0 },
                            },
                          }
                        : m,
                    ),
                  }),
                  materialId,
                )
              }
            />
            <p>
              <Tex
                tex={String.raw`n = ${selected === "incident" ? n1 : n2},\; k = 0`}
              />{" "}
              across the supported wavelength range.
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
              max={89.9}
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
        fileControls={files}
        status={`Analytic Fresnel solution · revision ${editor.revision}`}
        error={editor.error || fileError}
        defaultResult="angle"
        results={[
          {
            id: "volume",
            label: "Field volume",
            content: <PlanarFieldVolume volume={volume} />,
          },
          {
            id: "power",
            label: "Power and propagation",
            content: (
              <>
                <MetricList
                  aria-label="Calculated power"
                  items={[
                    {
                      label: "Reflected power R",
                      value: `${(100 * result.R).toFixed(4)}%`,
                    },
                    {
                      label: "Transmitted power T",
                      value: `${(100 * result.T).toFixed(4)}%`,
                    },
                  ]}
                />
                <Figure
                  compact
                  caption={
                    <>
                      Directions follow Snell’s law. Line lengths are schematic.{" "}
                      {result.propagating
                        ? "Angles are measured from the interface normal."
                        : "The exit field decays away from the interface; it is not a propagating transmitted ray."}
                    </>
                  }
                >
                  <svg
                    className="optics-directions"
                    viewBox="0 0 420 280"
                    role="img"
                    aria-label="Computed incident, reflected and transmitted directions"
                  >
                    <line x1="15" x2="405" y1="140" y2="140" />
                    <line
                      className="normal"
                      x1="210"
                      x2="210"
                      y1="10"
                      y2="270"
                    />
                    <line
                      x1={210 - 110 * Math.sin(d.excitation.incidenceAngleRad)}
                      y1={140 - 110 * Math.cos(d.excitation.incidenceAngleRad)}
                      x2="210"
                      y2="140"
                    />
                    <line
                      x1="210"
                      y1="140"
                      x2={210 + 110 * Math.sin(d.excitation.incidenceAngleRad)}
                      y2={140 - 110 * Math.cos(d.excitation.incidenceAngleRad)}
                    />
                    {result.transmittedAngleRad !== null && (
                      <line
                        x1="210"
                        y1="140"
                        x2={210 + 110 * Math.sin(result.transmittedAngleRad)}
                        y2={140 + 110 * Math.cos(result.transmittedAngleRad)}
                      />
                    )}
                    <text x="15" y="25">
                      Incident ↘
                    </text>
                    <text x="275" y="25">
                      Reflected ↗
                    </text>
                    <text x="20" y="265">
                      {result.propagating
                        ? `Transmitted: ${radiansToDegrees(result.transmittedAngleRad!).toFixed(2)}°`
                        : "Evanescent exit field · no normal transmitted power"}
                    </text>
                  </svg>
                </Figure>
                <p>
                  Tangential electric amplitudes:{" "}
                  <Tex
                    tex={String.raw`r = ${texComplex(result.r)},\quad t = ${texComplex(result.t)}`}
                  />
                  .
                </p>
              </>
            ),
          },
          {
            id: "angle",
            label: "Angle response",
            content: (
              <OpticsChart
                title="Angle response"
                xLabel="Incidence angle (°)"
                yLabel="Fraction of incident normal power"
                yDomain={[0, 1]}
                series={curves}
              />
            ),
          },
        ]}
      />
      {editor.storageMessage && <p role="status">{editor.storageMessage}</p>}
    </>
  );
}
