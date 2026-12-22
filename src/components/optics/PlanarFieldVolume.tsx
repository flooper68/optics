import { useEffect, useRef, useState } from "react";
import type { DerivedFieldScene } from "../../lib/rcwa-derived-scene";
import {
  DERIVED_QUANTITIES,
  type DerivedQuantity,
  type DerivedVolume,
} from "../../lib/rcwa-derived-volume";
import { Button, Disclosure, Field } from "../ui/Primitives";
import { Cluster } from "../ui/Layout";
import { Tex } from "../ui/Tex";
import Select from "../ui/Select";
import "../../styles/rcwa-derived-volume.css";
export function PlanarFieldVolume({ volume }: { volume: DerivedVolume }) {
  const host = useRef<HTMLDivElement>(null),
    scene = useRef<DerivedFieldScene | null>(null);
  const [error, setError] = useState(""),
    [quantity, setQuantity] = useState<DerivedQuantity>("electric"),
    [attempt, retry] = useState(0),
    [ready, setReady] = useState(false);
  const current = useRef({ volume, quantity });
  current.current = { volume, quantity };
  useEffect(() => {
    let disposed = false;
    setReady(false);
    setError("");
    import("../../lib/rcwa-derived-scene")
      .then(({ DerivedFieldScene }) => {
        if (disposed || !host.current) return;
        try {
          const s = new DerivedFieldScene(host.current, setError);
          scene.current = s;
          s.setVolume(current.current.volume);
          s.setQuantity(current.current.quantity);
          setReady(true);
        } catch {
          setError(
            "WebGL volume rendering is unavailable. Power results, field samples and the editor remain usable.",
          );
        }
      })
      .catch(() => setError("The volume renderer could not load."));
    return () => {
      disposed = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    scene.current?.setVolume(volume);
  }, [volume, ready]);
  useEffect(() => {
    scene.current?.setQuantity(quantity);
  }, [quantity, ready]);
  return (
    <section
      className="derived-volume optics-volume ui-flow"
      aria-label="Three-dimensional field quantities"
    >
      <Cluster>
        <Field label="Field quantity">
          {(props) => (
            <Select
              {...props}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value as DerivedQuantity)}
            >
              {Object.entries(DERIVED_QUANTITIES).map(([key, q]) => (
                <option key={key} value={key}>
                  {q.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </Cluster>
      <div className="derived-volume-stage">
        <div className="derived-volume-host" ref={host} />
        {error && (
          <div className="derived-volume-overlay">
            <p role="alert">{error}</p>
            <Button onClick={() => retry((x) => x + 1)}>Retry volume</Button>
          </div>
        )}
      </div>
      <Cluster center role="group" aria-label="Volume camera">
        <Button
          disabled={!ready}
          onClick={() => scene.current?.setCamera("perspective")}
        >
          Reset view
        </Button>
        <Button
          disabled={!ready}
          onClick={() => scene.current?.setCamera("front")}
        >
          Front
        </Button>
        <Button
          disabled={!ready}
          onClick={() => scene.current?.setCamera("top")}
        >
          Top
        </Button>
      </Cluster>
      <p className="ui-caption">
        <Tex tex={DERIVED_QUANTITIES[quantity].unitsTex} /> · peak{" "}
        {volume.peaks[quantity].toPrecision(5)} ·{" "}
        <Tex tex={`${volume.size}^3`} /> samples. Drag to orbit. Arrow
        directions are calculated; their lengths are schematic.
      </p>
      {quantity === "energy" && volume.invalidEnergy > 0 && (
        <p className="ui-caption">
          Stored energy is unavailable in absorbing or unsupported dispersive
          regions. Omitted values are not physical zero.
        </p>
      )}
      <Disclosure title="Field definitions and sampling limits">
        <p>
          Electric and magnetic values are squared complex field amplitudes,
          normalized to the incident plane wave. Flux is divided by incident
          irradiance; normal flux includes the incidence-angle projection.
          Stored energy is used only for nondispersive lossless media and is
          unavailable elsewhere. These are distinct quantities:
        </p>
        <Tex
          display
          label="Time-averaged flux, absorbed-power density and stored energy density"
          tex={String.raw`\langle\mathbf{S}\rangle=\tfrac12\operatorname{Re}(\mathbf{E}\times\mathbf{H}^*),\qquad \langle q\rangle=\tfrac12\,\omega\varepsilon_0\operatorname{Im}(\varepsilon)\,|\mathbf{E}|^2,\qquad \langle u\rangle=\tfrac14\left(\varepsilon_0\varepsilon|\mathbf{E}|^2+\mu_0|\mathbf{H}|^2\right)`}
        />
        <p>
          The solved plane wave is uniform laterally in these quadratic
          observables. A finite display box is not a finite beam. Thin layers
          and narrow standing-wave fringes may be unresolved on this{" "}
          <Tex tex={`${volume.size}^3`} /> display grid; use depth samples for
          boundary checks. No time-domain pulse is simulated.
        </p>
        <p>
          <a href="/references/#ref-byrnes-2016-multilayer">
            Byrnes: Poynting flux and field reconstruction
          </a>
          .
        </p>
      </Disclosure>
    </section>
  );
}
