import { api, useApi } from './api.js';

// Accès aux modules CRUD simples du serveur (/api/goals, /api/sessions, /api/hands…).
export function useCrud(resource) {
  const { data, error, reload } = useApi(`/${resource}`);
  const wrap = (fn) => async (...args) => { const r = await fn(...args); reload(); return r; };
  return {
    items: data ?? [],
    loaded: !!data,
    error,
    reload,
    create: wrap((values) => api.post(`/${resource}`, values)),
    update: wrap((id, values) => api.patch(`/${resource}/${id}`, values)),
    remove: wrap((id) => api.del(`/${resource}/${id}`)),
  };
}
