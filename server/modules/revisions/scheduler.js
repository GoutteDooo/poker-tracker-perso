import { createEmptyCard, fsrs, generatorParameters, Rating } from 'ts-fsrs';
import { parseDay, toDay } from '../../lib/dates.js';

// FSRS, l'algorithme de répétition espacée d'Anki. On travaille au jour près :
// pas d'étapes d'apprentissage en minutes, et pas de « fuzz » aléatoire, pour que
// l'intervalle affiché sur les boutons soit exactement celui appliqué.
// Les deux réglages (rétention visée, intervalle maximum) se modifient dans la page Réglages.
export const DEFAULT_SETTINGS = {
  request_retention: 0.95, // probabilité visée de bien se souvenir du spot le jour de la révision
  maximum_interval: 60, // en jours
};

export function makeScheduler({ request_retention, maximum_interval } = DEFAULT_SETTINGS) {
  return fsrs(generatorParameters({ request_retention, maximum_interval, enable_short_term: false, enable_fuzz: false }));
}

export const RATINGS = [
  { value: Rating.Again, label: 'À revoir' },
  { value: Rating.Hard, label: 'Difficile' },
  { value: Rating.Good, label: 'Bien' },
  { value: Rating.Easy, label: 'Facile' },
];

export function newCard(firstDay) {
  return createEmptyCard(parseDay(firstDay));
}

export function serializeCard(card) {
  return JSON.stringify(card);
}

export function deserializeCard(json) {
  const card = JSON.parse(json);
  card.due = new Date(card.due);
  card.last_review = card.last_review ? new Date(card.last_review) : undefined;
  return card;
}

// Calcule le nouvel état de la carte pour une note donnée.
export function grade(scheduler, card, rating, now = new Date()) {
  const { card: next } = scheduler.next(card, now, rating);
  return { card: next, dueDay: toDay(next.due) };
}

// Rejoue tout l'historique d'un spot avec les réglages actuels (recalcul des dates).
// `reviews` triées de la plus ancienne à la plus récente : [{ reviewed_at, rating }].
export function replayReviews(scheduler, reviews) {
  let card = createEmptyCard(new Date(reviews[0].reviewed_at));
  let before = card;
  for (const r of reviews) {
    before = card;
    card = scheduler.next(card, new Date(r.reviewed_at), r.rating).card;
  }
  return { card, dueDay: toDay(card.due), cardBefore: before };
}

// Intervalles obtenus en répétant toujours la même note, révision faite à la date prévue.
export function simulate(scheduler, rating, count) {
  let card = createEmptyCard(new Date(2026, 0, 1, 20));
  let now = card.due;
  const out = [];
  for (let i = 0; i < count; i++) {
    card = scheduler.next(card, now, rating).card;
    out.push(card.scheduled_days);
    now = card.due;
  }
  return out;
}

// Force une date de prochaine révision (décalage manuel ou au prochain jour libre).
export function withDueDay(card, day) {
  return { ...card, due: parseDay(day) };
}
