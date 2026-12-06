import { useState } from 'react';

// Formulaire générique piloté par une liste de champs :
// { name, label, type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox', options?, required?, placeholder? }
export default function EntityForm({ fields, initial = {}, submitLabel = 'Enregistrer', onSubmit, onCancel }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, initial[f.name] ?? (f.type === 'checkbox' ? false : '')])),
  );
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (name, value) => setValues((v) => ({ ...v, [name]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="form-grid">
        {fields.map((f) => (
          <label key={f.name} className={`field ${f.wide || f.type === 'textarea' ? 'wide' : ''} ${f.type === 'checkbox' ? 'checkbox' : ''}`}>
            {f.type === 'checkbox' ? (
              <>
                <input type="checkbox" checked={!!values[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
                <span>{f.label}</span>
              </>
            ) : (
              <>
                <span>{f.label}{f.required && ' *'}</span>
                <Input field={f} value={values[f.name]} onChange={(v) => set(f.name, v)} />
              </>
            )}
          </label>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Annuler</button>}
        <button className="btn primary" disabled={saving}>{submitLabel}</button>
      </div>
    </form>
  );
}

function Input({ field, value, onChange }) {
  const common = { value: value ?? '', required: field.required, placeholder: field.placeholder, onChange: (e) => onChange(e.target.value) };
  switch (field.type) {
    case 'textarea':
      return <textarea rows={field.rows ?? 3} {...common} />;
    case 'select':
      return (
        <select {...common}>
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case 'number':
      return <input type="number" step={field.step ?? 'any'} min={field.min} {...common} />;
    default:
      return <input type={field.type ?? 'text'} {...common} />;
  }
}
