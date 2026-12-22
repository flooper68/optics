import { useId, type ReactNode } from 'react';
import '../../styles/optics-workspace.css';

export function ParameterInspector({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  const id = useId();
  return <section className="optics-inspector" aria-labelledby={id}><h3 id={id}>{title}</h3>{description && <div className="optics-help">{description}</div>}<div className="optics-controls">{children}</div></section>;
}
