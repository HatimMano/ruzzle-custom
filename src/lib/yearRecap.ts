import { fetchMyYearStats, type YearStats } from './api'

// Bilan de l'année écoulée, proposé tout le mois de janvier : à la fin du premier défi
// joué (une fois), puis à la demande depuis l'accueil.
export const MIN_PLAYED_FOR_RECAP = 5

export function recapYearFor(date: string): number | null {
  return date.slice(5, 7) === '01' ? Number(date.slice(0, 4)) - 1 : null
}

// En preview (`?daily=2027-01-01` avant l'heure) l'année n'est pas finie : ne rien
// mémoriser, sinon le joueur garderait un bilan incomplet et ne le reverrait pas.
const isYearOver = (year: number) => new Date().getFullYear() > year

const statsKey = (year: number) => `griddle:year_stats:${year}`
const seenKey = (year: number) => `griddle:year_recap_seen:${year}`

export async function loadYearStats(year: number): Promise<YearStats | null> {
  try {
    const cached = localStorage.getItem(statsKey(year))
    if (cached) return JSON.parse(cached) as YearStats
  } catch { /* cache illisible : on recalcule */ }
  const stats = await fetchMyYearStats(year)
  if (stats && isYearOver(year)) localStorage.setItem(statsKey(year), JSON.stringify(stats))
  return stats
}

export function isRecapSeen(year: number): boolean {
  return localStorage.getItem(seenKey(year)) === '1'
}

export function markRecapSeen(year: number) {
  if (isYearOver(year)) localStorage.setItem(seenKey(year), '1')
}
