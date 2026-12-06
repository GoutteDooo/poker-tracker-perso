import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { api, useApi } from '../../api.js';
import SpotBuilder, { canCreate } from './SpotBuilder.jsx';

// Rattache un ancien spot (saisi à la main) à l'arbre, ou modifie la séquence / l'adversaire d'un spot de l'arbre.
// L'historique de révisions est conservé.
export default function TreeSpotDialog({ spot, onClose, onSaved }) {
  const { data: spots } = useApi('/revisions/spots');
  const [path, setPath] = useState(() => ({ format: spot.format ?? null, actions: spot.actions ? JSON.parse(spot.actions) : [] }));
  const [opponent, setOpponent] = useState(spot.opponent ?? null);
  const [error, setError] = useState(null);
  const ready = canCreate(path, opponent, spots ?? [], spot.id);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/revisions/spots/${spot.id}`, { ...path, opponent });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal title={spot.format ? 'Modifier le spot' : `Rattacher « ${spot.name} » à l’arbre`} onClose={onClose} width={720}>
      <form className="form" onSubmit={submit}>
        {!spot.format && <p className="muted small">Choisis la séquence qui correspond à ce spot. Il prendra le nom généré et gardera tout son historique.</p>}
        <SpotBuilder
          value={path}
          onChange={(p) => { setPath(p); setOpponent(null); setError(null); }}
          opponent={opponent}
          onOpponent={setOpponent}
          existing={spots ?? []}
          excludeId={spot.id}
        />
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={!ready}>Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}
