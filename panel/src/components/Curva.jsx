import { fechaCorta, pct } from '../lib/formato.js';

// Curva S: avance real acumulado vs. programado (lineal entre inicio y fin previsto).
export default function Curva({ real, programado, alto = 220 }) {
  const puntos = [...real, ...programado];
  if (real.length === 0) {
    return <p className="nota">La curva aparece cuando se registran los primeros avances.</p>;
  }
  const t = (d) => new Date(d + 'T00:00:00Z').getTime();
  let min = Math.min(...puntos.map((p) => t(p.fecha)));
  let max = Math.max(...puntos.map((p) => t(p.fecha)));
  if (max === min) { min -= 86400000 * 3; max += 86400000 * 3; }
  const W = 640, H = alto, pl = 44, pr = 16, pt = 14, pb = 30;
  const x = (d) => pl + ((t(d) - min) / (max - min)) * (W - pl - pr);
  const yMax = Math.max(100, ...real.map((p) => p.pct));
  const y = (v) => pt + (1 - v / yMax) * (H - pt - pb);
  const escalon = real.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.fecha).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ');
  const ultimo = real[real.length - 1];
  const marcas = [0, 25, 50, 75, 100];

  return (
    <figure className="curva">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Curva de avance: ${pct(ultimo.pct.toFixed(1))} ejecutado al ${fechaCorta(ultimo.fecha)}`}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={pl} x2={W - pr} y1={y(m)} y2={y(m)} className="curva__g" />
            <text x={pl - 8} y={y(m) + 4} textAnchor="end" className="curva__t">{m}%</text>
          </g>
        ))}
        {programado.length === 2 && (
          <line x1={x(programado[0].fecha)} y1={y(0)} x2={x(programado[1].fecha)} y2={y(100)} className="curva__p" />
        )}
        <path d={escalon} className="curva__r" />
        {real.map((p) => <circle key={p.fecha} cx={x(p.fecha)} cy={y(p.pct)} r="3.2" className="curva__pt" />)}
        <text x={pl} y={H - 8} className="curva__t">{fechaCorta(new Date(min).toISOString())}</text>
        <text x={W - pr} y={H - 8} textAnchor="end" className="curva__t">{fechaCorta(new Date(max).toISOString())}</text>
      </svg>
      <figcaption className="curva__ley">
        <span><i className="l-r" />Ejecutado</span>
        {programado.length === 2 && <span><i className="l-p" />Programado</span>}
      </figcaption>
    </figure>
  );
}
