import { Fragment, useState } from "react";
import type { C } from "../../lib/optics/complex";
import { Tex } from "../ui/Tex";
import type { ExperimentDocument } from "../../lib/optics/document";
import {
  inspectMatrices,
  type Matrix2,
} from "../../lib/optics/matrix-inspection";
import { Button } from "../ui/Primitives";
import { Cluster } from "../ui/Layout";

/** One matrix entry for display: 4 significant digits, dropping a negligible real or imaginary part. */
function texEntry(value: C) {
  const size = Math.hypot(value.re, value.im);
  if (size === 0) return "0";
  const part = (x: number) => {
    const text = Math.abs(x).toPrecision(4);
    const [mantissa, exponent] = text.split("e");
    const trimmed = mantissa.includes(".")
      ? mantissa.replace(/\.?0+$/, "")
      : mantissa;
    return exponent
      ? String.raw`${trimmed}\times10^{${Number(exponent)}}`
      : trimmed;
  };
  const tiny = (x: number) => Math.abs(x) < size * 1e-6;
  if (tiny(value.im)) return (value.re < 0 ? "-" : "") + part(value.re);
  if (tiny(value.re))
    return (value.im < 0 ? "-" : "") + part(value.im) + String.raw`\,i`;
  return `${value.re < 0 ? "-" : ""}${part(value.re)}${value.im < 0 ? "-" : "+"}${part(value.im)}\\,i`;
}
const texMatrix = (m: Matrix2) =>
  String.raw`\begin{pmatrix}${texEntry(m[0])} & ${texEntry(m[1])}\\ ${texEntry(m[2])} & ${texEntry(m[3])}\end{pmatrix}`;

export function MatrixInspector({
  document,
  selection,
  onSelect,
}: {
  document: ExperimentDocument;
  selection: string;
  onSelect: (id: string) => void;
}) {
  const [representation, setRepresentation] = useState<
    "transfer" | "scattering"
  >("transfer");
  let data;
  try {
    data = inspectMatrices(document);
  } catch (e) {
    return <p role="alert">{String(e)}</p>;
  }
  const transfer = representation === "transfer";
  // Symbols follow the physical order: I01, P1, I12, P2, …
  let interfaceIndex = 0,
    layerIndex = 0;
  const cards = data.steps.map((step) => {
    const isInterface = step.name.startsWith("Interface");
    const symbol = isInterface
      ? `${transfer ? "I" : "S"}_{${interfaceIndex}${interfaceIndex >= 9 ? "," : ""}${++interfaceIndex}}`
      : `${transfer ? "P" : "S"}_{${++layerIndex}}`;
    return {
      ...step,
      symbol,
      matrix: transfer ? step.transfer : step.scattering,
    };
  });
  return (
    <section className="optics-method optics-matrix-inspector ui-flow">
      <h2>Interface and propagation matrices</h2>
      <Cluster center role="group" aria-label="Matrix representation">
        <Button
          aria-pressed={transfer}
          onClick={() => setRepresentation("transfer")}
        >
          Transfer
        </Button>
        <Button
          aria-pressed={!transfer}
          onClick={() => setRepresentation("scattering")}
        >
          Scattering
        </Button>
      </Cluster>
      {transfer ? (
        <Tex
          display
          label="Transfer matrix"
          tex={String.raw`\begin{pmatrix}E^+\\ E^-\end{pmatrix}_{\text{left}}=M\begin{pmatrix}E^+\\ E^-\end{pmatrix}_{\text{right}},\qquad M=I_{01}\,P_1\,I_{12}\cdots`}
        />
      ) : (
        <Tex
          display
          label="Scattering matrix"
          tex={String.raw`\begin{pmatrix}E^-_{\text{left}}\\ E^+_{\text{right}}\end{pmatrix}=S\begin{pmatrix}E^+_{\text{left}}\\ E^-_{\text{right}}\end{pmatrix}`}
        />
      )}
      <div
        className="optics-matrix-chain"
        role="list"
        aria-label={
          transfer
            ? "Transfer matrices in physical order"
            : "Scattering matrices in physical order"
        }
      >
        {cards.map((card, i) => (
          <Fragment key={i}>
            {i > 0 && (
              <span className="optics-matrix-operator" aria-hidden="true">
                {transfer ? "×" : "→"}
              </span>
            )}
            <button
              type="button"
              role="listitem"
              className="optics-matrix-card"
              aria-pressed={card.selection === selection}
              aria-label={`${card.name} matrix`}
              onClick={() => onSelect(card.selection)}
            >
              <span className="optics-matrix-name">{card.name}</span>
              {card.matrix ? (
                <Tex tex={`${card.symbol}=${texMatrix(card.matrix)}`} />
              ) : (
                <span className="optics-matrix-missing">
                  Overflow: not representable
                </span>
              )}
            </button>
          </Fragment>
        ))}
        {transfer && !data.failure && (
          <>
            <span className="optics-matrix-operator" aria-hidden="true">
              =
            </span>
            <div className="optics-matrix-card is-product" role="listitem">
              <span className="optics-matrix-name">Stack product</span>
              <Tex tex={`M=${texMatrix(data.product)}`} />
            </div>
          </>
        )}
      </div>
      <p className="ui-caption">
        {transfer
          ? "Written in physical order from the incident side. M acts on the exit-side amplitudes, so the last interface is applied to them first."
          : "Scattering blocks compose by eliminating the amplitudes between them, not by ordinary matrix multiplication."}{" "}
        Amplitudes are tangential electric fields; these are wave matrices, not
        ray-transfer ABCD matrices. Select a matrix to select the region it
        belongs to; each interface belongs to the region on its incident side.
      </p>
      {data.failure ? (
        <p role="status" className="optics-matrix-result is-failure">
          {data.failure} The power and field results remain computed with stable
          scattering composition: <Tex tex={`r = ${texEntry(data.solved.r)}`} />
          .
        </p>
      ) : (
        <dl className="optics-matrix-result">
          {data.warning && <p className="ui-caption">{data.warning}</p>}
          <div>
            <dt>Direct transfer product</dt>
            <dd>
              <Tex
                tex={String.raw`r = ${texEntry(data.r!)},\quad t = ${texEntry(data.t!)}`}
              />
            </dd>
          </div>
          <div>
            <dt>Stable scattering solution</dt>
            <dd>
              <Tex tex={`r = ${texEntry(data.solved.r)}`} />
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}
