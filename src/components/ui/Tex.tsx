import katex from 'katex';
import { useMemo } from 'react';
import 'katex/dist/katex.min.css';

/* LaTeX math rendered by KaTeX, with MathML for assistive technology.
   Inline by default; `display` gives a scrollable equation block with a label.
   Same options as MathEquation.astro: authoring errors fail the build. */
export function Tex({ tex, display = false, label }: { tex: string; display?: boolean; label?: string }) {
  const html = useMemo(() => katex.renderToString(tex, {
    displayMode: display,
    output: 'htmlAndMathml',
    throwOnError: true,
    strict: 'error',
    trust: false,
  }), [tex, display]);
  if (!display) return <span className="ui-tex" dangerouslySetInnerHTML={{ __html: html }} />;
  return <div className="ui-tex-display" tabIndex={0} role="region" aria-label={label ?? 'Equation'} dangerouslySetInnerHTML={{ __html: html }} />;
}
