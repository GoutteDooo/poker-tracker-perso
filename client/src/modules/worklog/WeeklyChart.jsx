import { useState } from 'react';
import { formatShort } from '../../dates.js';
import { formatHours } from './shared.js';

// Colonnes « heures par semaine » pour une seule série, avec la ligne d'objectif.
export default function WeeklyChart({ title, history, field, target, kind }) {
  const [hover, setHover] = useState(null);
  const values = history.map((w) => w[field] / 60);
  const targetH = target ?? 0;
  const max = niceMax(Math.max(targetH, ...values, 1));
  const ticks = [0, max / 2, max];
  const H = 160;
  const y = (h) => H - (h / max) * H;
  const lastIndex = history.length - 1;

  return (
    <figure className="chart">
      <figcaption>
        <strong>{title}</strong>
        <span className="muted small">heures par semaine, 12 dernières semaines</span>
      </figcaption>
      <div className="chart-body">
        <div className="chart-axis">
          {ticks.slice().reverse().map((t) => <span key={t}>{fmtTick(t)}</span>)}
        </div>
        <div className="chart-plot" style={{ height: H }} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => <div key={t} className="gridline" style={{ top: y(t) }} />)}
          {target ? (
            <div className="target-line" style={{ top: y(targetH) }}>
              <span>objectif {fmtTick(targetH)}</span>
            </div>
          ) : null}
          <div className="bars">
            {history.map((w, i) => {
              const h = values[i];
              const reached = target && h >= target;
              return (
                <div key={w.from} className="bar-slot" onMouseEnter={() => setHover(i)}>
                  {i === lastIndex && h > 0 && <span className="bar-value" style={{ bottom: (h / max) * H + 4 }}>{formatHours(w[field])}</span>}
                  <div className={`bar kind-${kind} ${hover === i ? 'hover' : ''}`} style={{ height: Math.max(h > 0 ? 2 : 0, (h / max) * H) }} />
                  {hover === i && (
                    <div className="tooltip">
                      <span className="muted">Semaine du {formatShort(w.from)}</span>
                      <strong>{formatHours(w[field])}</strong>
                      {target ? <span className="muted">{reached ? 'objectif atteint' : `objectif ${fmtTick(targetH)}`}</span> : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="chart-x">
        <span className="chart-axis-spacer" />
        {history.map((w, i) => (
          <span key={w.from}>{i % 2 === lastIndex % 2 ? formatShort(w.from).replace(/^\S+\s/, '') : ''}</span>
        ))}
      </div>
      <details className="chart-table">
        <summary>Voir en tableau</summary>
        <table className="table">
          <thead><tr><th>Semaine du</th><th className="num">Heures</th></tr></thead>
          <tbody>
            {history.slice().reverse().map((w) => (
              <tr key={w.from}><td>{formatShort(w.from)}</td><td className="num">{formatHours(w[field])}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function niceMax(v) {
  const steps = [2, 4, 6, 10, 20, 30, 40, 50, 60, 80, 100];
  return steps.find((s) => s >= v * 1.1) ?? Math.ceil(v / 20) * 20;
}

const fmtTick = (h) => `${Math.round(h * 10) / 10} h`;
