import { useMemo, useState } from "react";
import { Tex } from "../ui/Tex";
import { kkCurve, type KKSettings } from "../../lib/optics/kramers-kronig";
import { OpticsChart } from "./OpticsChart";
import { ParameterNumber } from "./ParameterNumber";
import { Button, Field } from "../ui/Primitives";
import Select from "../ui/Select";
import { downloadText } from "../../lib/optics/handoff";
const initial: KKSettings = {
  start: 0.1,
  end: 8,
  samples: 512,
  tail: "zero",
  tailScale: 1,
};
export function KramersKronigExperiment() {
  const [settings, setSettings] = useState(initial),
    [past, setPast] = useState<KKSettings[]>([]);
  const update = (patch: Partial<KKSettings>) => {
    setPast((p) => [...p.slice(-49), settings]);
    setSettings((s) => ({ ...s, ...patch }));
  };
  const calculation = useMemo(() => {
    try {
      const rows = kkCurve(settings),
        fine = kkCurve({
          ...settings,
          samples: Math.min(8192, settings.samples * 2),
        });
      return {
        rows,
        error: "",
        maxError: Math.max(
          ...rows.slice(10, -10).map((p) => Math.abs(p.estimate - p.reference)),
        ),
        quadratureChange: Math.max(
          ...rows
            .slice(10, -10)
            .map((p, i) => Math.abs(p.estimate - fine[i + 10].estimate)),
        ),
      };
    } catch (e) {
      return { rows: [], error: String(e), maxError: 0, quadratureChange: 0 };
    }
  }, [settings]);
  return (
    <>
      <section className="optics-material-editor ui-flow">
        <h2>Reconstruction settings</h2>
        <div className="ui-cluster">
          <Button
            disabled={!past.length}
            onClick={() => {
              setSettings(past.at(-1)!);
              setPast((p) => p.slice(0, -1));
            }}
          >
            Undo
          </Button>
          <Button onClick={() => update(initial)}>Reset</Button>
        </div>
        <p>
          Known reference:{" "}
          <Tex
            tex={String.raw`\chi(\omega) = \dfrac{9}{9 - \omega^2 - 0.3\,i\omega}`}
          />
          , with frequencies expressed in{" "}
          <Tex tex={String.raw`10^{15}\,\mathrm{rad/s}`} />. Reconstruct{" "}
          <Tex tex={String.raw`\chi_1`} /> from <Tex tex={String.raw`\chi_2`} />
          ; the background <Tex tex={String.raw`\varepsilon_\infty`} /> is
          separate.
        </p>
        <ParameterNumber
          label="Window start"
          unit="10¹⁵ rad/s"
          value={settings.start}
          min={0}
          max={5}
          step={0.1}
          onChange={(start) => update({ start })}
        />
        <ParameterNumber
          label="Window end"
          unit="10¹⁵ rad/s"
          value={settings.end}
          min={0.2}
          max={30}
          step={0.1}
          onChange={(end) => update({ end })}
        />
        <Field label="Quadrature intervals">
          {(props) => (
            <Select
              {...props}
              value={settings.samples}
              onChange={(e) => update({ samples: Number(e.target.value) })}
            >
              {[64, 128, 256, 512, 1024, 2048, 4096, 8192].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Outside the observed window">
          {(props) => (
            <Select
              {...props}
              value={settings.tail}
              onChange={(e) =>
                update({ tail: e.target.value as KKSettings["tail"] })
              }
            >
              <option value="zero">Assume zero response</option>
              <option value="model">Supply Lorentz-model tails</option>
            </Select>
          )}
        </Field>
        {settings.tail === "model" && (
          <ParameterNumber
            label="Supplied tail scale"
            value={settings.tailScale}
            min={0}
            max={2}
            step={0.1}
            onChange={(tailScale) => update({ tailScale })}
          />
        )}
      </section>
      <section className="optics-results ui-flow">
        <h2>Reconstruction and error</h2>
        {calculation.error ? (
          <p role="alert">{calculation.error}</p>
        ) : (
          <>
            <p>
              Observed window:{" "}
              <Tex
                tex={String.raw`${settings.start}\text{–}${settings.end}\times 10^{15}\,\mathrm{rad/s}`}
              />
              .{" "}
              {settings.tail === "model" ? (
                <>
                  Outside it, the known Lorentz model supplies tails scaled by{" "}
                  {settings.tailScale}, integrated to{" "}
                  <Tex tex={String.raw`100\times 10^{15}\,\mathrm{rad/s}`} />.
                </>
              ) : (
                "Outside it, the response is assumed zero."
              )}{" "}
              This assumption is not a measurement.
            </p>
            <OpticsChart
              title="Real susceptibility"
              xLabel="Angular frequency (10¹⁵ rad/s)"
              yLabel="χ₁"
              series={[
                {
                  name: "Analytic reference",
                  points: calculation.rows.map((p) => ({
                    x: p.x,
                    y: p.reference,
                  })),
                },
                {
                  name: "Reconstructed",
                  points: calculation.rows.map((p) => ({
                    x: p.x,
                    y: p.estimate,
                  })),
                },
              ]}
            />
            <p>
              Maximum absolute error over the central 72% of the input window:{" "}
              <output>{calculation.maxError.toPrecision(5)}</output>. Change on
              doubling the quadrature intervals:{" "}
              {calculation.quadratureChange.toPrecision(5)}. The outer 5% on
              each side is not plotted; edge estimates are particularly
              sensitive to missing data. Grid convergence does not remove window
              error.
            </p>
            <Button
              onClick={() =>
                downloadText(
                  "kramers-kronig.csv",
                  "# model=lorentz-9-3-0.3; settings=" +
                    JSON.stringify(settings) +
                    "; omega_unit=1e15_rad_s; reference=analytic\nomega,chi1_reference,chi1_reconstructed\n" +
                    calculation.rows
                      .map((p) => [p.x, p.reference, p.estimate].join(","))
                      .join("\n"),
                  "text/csv",
                )
              }
            >
              Export reconstruction CSV
            </Button>
          </>
        )}
      </section>
    </>
  );
}
