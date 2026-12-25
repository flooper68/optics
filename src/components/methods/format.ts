/** 0.00063 → 0.06 %, with two digits. */
export function errorText(e: number): string {
  const p = e * 100; if (p === 0) return '0 %'; if (p < 0.0001) return `${Number(p.toExponential(0).split('e')[0])}·10${[...p.toExponential(0).split('e')[1]].map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? '⁻').join('')} %`; return `${Number(p.toPrecision(2)).toLocaleString('en', { maximumFractionDigits: 5, useGrouping: false })} %`;
}
/** Labels of a logarithmic time axis: 0.01 ms, 1 ms, 10 s. */
export const timeTick = (ms: number): string => ms < 1000 ? `${Number(ms.toPrecision(1))} ms` : `${Number((ms / 1000).toPrecision(1))} s`;
export const timeText = (ms: number): string => ms < 0.099 ? 'under 0.1 ms' : ms < 1000 ? `${Number(ms.toPrecision(2))} ms` : `${Number((ms / 1000).toPrecision(2))} s`;
