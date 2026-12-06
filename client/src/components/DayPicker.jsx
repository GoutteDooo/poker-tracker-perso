import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { formatLong } from '../dates.js';

// Sélecteur de date qui signale si un autre spot est déjà prévu ce jour-là
// et propose le prochain jour libre.
export default function DayPicker({ value, onChange, excludeSpotId = 0 }) {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    if (!value) return setInfo(null);
    let cancelled = false;
    api.get(`/revisions/day-check?date=${value}&exclude=${excludeSpotId}`).then((r) => !cancelled && setInfo(r), () => {});
    return () => { cancelled = true; };
  }, [value, excludeSpotId]);

  return (
    <div className="day-picker">
      <input type="date" value={value} required onChange={(e) => onChange(e.target.value)} />
      {info?.taken.length > 0 && (
        <div className="notice warn">
          Déjà prévu ce jour-là : <strong>{info.taken.map((s) => s.name).join(', ')}</strong>.{' '}
          <button type="button" className="link" onClick={() => onChange(info.nextFree)}>
            Prendre le prochain jour libre ({formatLong(info.nextFree)})
          </button>
        </div>
      )}
    </div>
  );
}
