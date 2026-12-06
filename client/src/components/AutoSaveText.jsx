import { useEffect, useRef, useState } from 'react';

// Zone de texte qui grandit avec son contenu et s'enregistre seule
// (1 s après la dernière frappe, et quand on quitte le champ).
export default function AutoSaveText({ value, onSave, placeholder, className = '', minRows = 3 }) {
  const [text, setText] = useState(value);
  const [state, setState] = useState('idle'); // idle | dirty | saving | saved | error
  const saved = useRef(value);
  const timer = useRef(null);
  const ref = useRef(null);

  const save = async () => {
    clearTimeout(timer.current);
    const current = ref.current?.value ?? text;
    if (current === saved.current) return;
    setState('saving');
    try {
      await onSave(current);
      saved.current = current;
      setState('saved');
    } catch {
      setState('error');
    }
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [text]);

  useEffect(() => () => { clearTimeout(timer.current); }, []);

  return (
    <div className="autosave">
      <textarea
        ref={ref}
        className={className}
        rows={minRows}
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value);
          setState('dirty');
          clearTimeout(timer.current);
          timer.current = setTimeout(save, 1000);
        }}
        onBlur={save}
      />
      <span className={`autosave-state ${state}`}>
        {{ dirty: 'modifié…', saving: 'enregistrement…', saved: 'enregistré', error: 'erreur d’enregistrement' }[state] ?? ''}
      </span>
    </div>
  );
}
