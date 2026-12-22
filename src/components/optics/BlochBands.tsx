import type { ExperimentDocument } from "../../lib/optics/document";
import { Tex } from "../ui/Tex";
import { blochCurve, blochEdges } from "../../lib/optics/bloch-1d";
import { OpticsChart } from "./OpticsChart";
import { Disclosure } from "../ui/Primitives";
export function BlochBands({ document: d }: { document: ExperimentDocument }) {
  let rows;
  try {
    rows = blochCurve(
      d,
      d.study.kind === "wavelength-sweep" ? d.study.startNm : 400,
      d.study.kind === "wavelength-sweep" ? d.study.endNm : 900,
    );
  } catch (e) {
    return (
      <section id="bloch-bands" className="optics-method ui-flow">
        <h2>Bloch bands</h2>
        <p role="status">{String(e)}</p>
      </section>
    );
  }
  const edges = blochEdges(
    d,
    d.study.kind === "wavelength-sweep" ? d.study.startNm : 400,
    d.study.kind === "wavelength-sweep" ? d.study.endNm : 900,
  );
  return (
    <section id="bloch-bands" className="optics-method ui-flow">
      <h2>Bloch bands of the infinite AB crystal</h2>
      <p>
        This panel always uses normal incidence and a lossless unit cell. The
        finite mirror above retains its selected angle and pair count. Changing
        only pair count leaves these bands unchanged.
      </p>
      <OpticsChart
        title="Folded Bloch phase and attenuation"
        xLabel="Normalized frequency a / λ"
        yLabel="Dimensionless"
        series={[
          {
            name: "Re(K)a / π",
            points: rows.map((r) => ({
              x: r.normalizedFrequency,
              y: r.ka / Math.PI,
            })),
          },
          {
            name: "Im(K)a",
            points: rows.map((r) => ({
              x: r.normalizedFrequency,
              y: r.attenuation,
            })),
          },
        ]}
      />
      <p>
        Refined band-edge wavelengths:{" "}
        {edges.length
          ? edges.map((w) => w.toFixed(2) + " nm").join(", ")
          : "none in this interval"}
        . Detected transitions are refined by bisection; an unresolved gap
        between initial samples may still be missed. Nonzero{" "}
        <Tex tex={String.raw`\operatorname{Im}K`} /> indicates attenuation per
        unit cell in a directional 1D stop band.
      </p>
      <p>
        <a href="/references/#ref-joannopoulos-2008-photonic-crystals">
          Joannopoulos, Johnson, Winn and Meade, Photonic Crystals (2nd ed.,
          2008)
        </a>
        , chapter 4, connects multilayer reflection to Bloch propagation and gap
        attenuation.
      </p>
      <Disclosure title="Basis, branches and scope">
        <p>
          The state is <Tex tex={String.raw`[E_t,\; Z_0H_t]`} />, with the
          magnetic sign chosen for positive forward flux. With phase thickness{" "}
          <Tex tex={String.raw`\delta`} />, a layer matrix and the Bloch
          condition for the period matrix <Tex tex="P" /> are
        </p>
        <Tex
          display
          label="Layer matrix and Bloch condition"
          tex={String.raw`\begin{pmatrix}\cos\delta & i\sin\delta/Y\\ iY\sin\delta & \cos\delta\end{pmatrix},\qquad \cos(Ka)=\tfrac{1}{2}\operatorname{Tr}P`}
        />
        <p>
          In lossless pass bands the folded real branch lies in{" "}
          <Tex tex={String.raw`[0,\pi/a]`} />; in gaps the passive branch has{" "}
          <Tex tex={String.raw`\operatorname{Im}K \ge 0`} /> and{" "}
          <Tex tex={String.raw`(\operatorname{Re}K)\,a`} /> is 0 or{" "}
          <Tex tex={String.raw`\pi`} />. Reversing AB changes termination but
          not the infinite-cell eigenvalues.
        </p>
        <p>
          The real half-trace test applies only to the stated lossless model.
          Absorbing datasets disable this classifier. These are not
          omnidirectional three-dimensional photonic gaps.
        </p>
      </Disclosure>
    </section>
  );
}
