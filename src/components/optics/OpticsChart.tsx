import { useId, useState } from "react";
import { Disclosure } from "../ui/Primitives";
import "../../styles/optics-foundations.css";
export function OpticsChart({
  title,
  xLabel,
  yLabel,
  series,
  yDomain,
}: {
  title: string;
  xLabel: string;
  yLabel: string;
  series: { name: string; points: { x: number; y: number }[] }[];
  /** Fixed y range, e.g. [0, 1] for power fractions; otherwise fitted to the data. */
  yDomain?: [number, number];
}) {
  const id = useId(),
    [hover, setHover] = useState<number | null>(null);
  const points = series
    .flatMap((s) => s.points)
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (!points.length) return <p>No finite samples in this range.</p>;
  const xmin = Math.min(...points.map((p) => p.x)),
    xmax = Math.max(...points.map((p) => p.x));
  const dataMin = Math.min(...points.map((p) => p.y)),
    dataMax = Math.max(...points.map((p) => p.y));
  // Round-off just outside a fixed domain (e.g. A = -4e-16) does not widen the axis.
  const ymin = yDomain
      ? dataMin < yDomain[0] - 1e-9
        ? dataMin
        : yDomain[0]
      : Math.min(0, dataMin),
    ymax = yDomain
      ? dataMax > yDomain[1] + 1e-9
        ? dataMax
        : yDomain[1]
      : Math.max(1e-9, dataMax);
  const X = (x: number) => 60 + ((x - xmin) / (xmax - xmin || 1)) * 620,
    Y = (y: number) => 220 - ((y - ymin) / (ymax - ymin || 1)) * 190;
  return (
    <figure className="ui-figure ui-flow optics-figure optics-chart">
      <figcaption className="ui-figure-title" id={id}>
        {title}
      </figcaption>
      <svg
        viewBox="0 0 720 280"
        role="img"
        aria-labelledby={id}
        onMouseMove={(e) =>
          setHover(
            xmin +
              (((e.nativeEvent.offsetX / e.currentTarget.clientWidth) * 720 -
                60) /
                620) *
                (xmax - xmin),
          )
        }
        onMouseLeave={() => setHover(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line
              x1="60"
              x2="680"
              y1={30 + 190 * t}
              y2={30 + 190 * t}
              className="chart-grid"
            />
            <text x="53" y={35 + 190 * t} textAnchor="end">
              {Number((ymax - (ymax - ymin) * t).toPrecision(3))}
            </text>
          </g>
        ))}
        {series.map((s, i) => (
          <path
            key={s.name}
            className={`chart-line chart-line-${i % 3}`}
            d={s.points
              .map((p, j) =>
                Number.isFinite(p.y)
                  ? `${j && Number.isFinite(s.points[j - 1].y) ? "L" : "M"}${X(p.x).toFixed(3)},${Y(p.y).toFixed(3)}`
                  : "",
              )
              .join(" ")}
          />
        ))}
        <text x="60" y="243">
          {xmin.toPrecision(4)}
        </text>
        <text x="680" y="243" textAnchor="end">
          {xmax.toPrecision(4)}
        </text>
        <text x="370" y="268" textAnchor="middle">
          {xLabel}
        </text>
        <text x="60" y="18">
          {yLabel}
        </text>
      </svg>
      <p className="optics-chart-legend">
        {series.map((s, i) => (
          <span key={s.name} className={`chart-key chart-key-${i % 3}`}>
            {s.name}
            {hover !== null && s.points.length
              ? `: ${s.points.reduce((a, b) => (Math.abs(b.x - hover) < Math.abs(a.x - hover) ? b : a)).y.toPrecision(4)}`
              : ""}{" "}
          </span>
        ))}
      </p>
      <Disclosure title="Sample values">
        <div className="optics-table">
          <table>
            <thead>
              <tr>
                <th>{xLabel}</th>
                {series.map((s) => (
                  <th key={s.name}>
                    {s.name} ({yLabel})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series[0].points
                .filter(
                  (_, i) =>
                    i %
                      Math.max(1, Math.floor(series[0].points.length / 30)) ===
                    0,
                )
                .map((p) => (
                  <tr key={p.x}>
                    <td>{p.x.toPrecision(5)}</td>
                    {series.map((s) => (
                      <td key={s.name}>
                        {s.points.find((q) => q.x === p.x)?.y.toPrecision(5) ??
                          "—"}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </figure>
  );
}
