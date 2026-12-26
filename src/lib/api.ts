import { supabase } from './supabase'

// ─── Auth ────────────────────────────────────────────────────────────────────

export async function ensureAuth(): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession()
  let userId: string
  if (session?.user) {
    userId = session.user.id
  } else {
    const { data, error } = await supabase.auth.signInAnonymously()
    if (error) throw error
    userId = data.user!.id
  }
  // Toujours s'assurer que le profil existe (résiste au drop/recreate de la table)
  await supabase.from('profiles').upsert({ id: userId }, { onConflict: 'id' })
  return userId
}

export async function getUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession()
  return session?.user?.id ?? null
}

export async function setDisplayName(name: string): Promise<void> {
  const userId = await ensureAuth()
  const { error } = await supabase
    .from('profiles')
    .update({ display_name: name })
    .eq('id', userId)
  if (error) throw error
}

// ─── Daily challenge ─────────────────────────────────────────────────────────

// pyramid_found est jsonb côté DB. Pour les modes pyramide simples : Record<number, string>.
// Pour Triddle : Record<string, Record<number, string>> (clé = index de la grille).
export type PyramidFoundPayload =
  | Record<number, string>
  | Record<string, Record<number, string>>

export interface DailyResultPayload {
  date: string
  mode: string
  elapsedSecs: number
  completed: boolean
  levelsFound: number
  score: number
  foundWords: string[]
  pyramidFound: PyramidFoundPayload
}

// Tous les modes passent par l'Edge Function submit_daily : elle régénère la
// grille serveur, revalide les mots et recalcule le score canoniquement.
// (L'insert direct client historique de Ruddle/Speedle était de toute façon
// bloqué par RLS en prod — supprimé le 2026-07-25 avec l'entrée de Ruddle en
// rotation dominicale.)
async function submitDailyResultViaEdgeFunction(payload: DailyResultPayload): Promise<void> {
  const { data, error } = await supabase.functions.invoke('submit_daily', {
    body: {
      date: payload.date,
      mode: payload.mode,
      elapsedSecs: payload.elapsedSecs,
      foundWords: payload.foundWords,
      pyramidFound: payload.pyramidFound,
    },
  })
  if (error) {
    console.error('[submitDailyResult] edge function error:', error)
    return
  }
  if (data && (data as { ok?: boolean }).ok === false) {
    console.error('[submitDailyResult] server rejected:', data)
    return
  }
  console.log('[submitDailyResult] success', data)
}

export async function submitDailyResult(payload: DailyResultPayload): Promise<void> {
  await ensureAuth()
  return submitDailyResultViaEdgeFunction(payload)
}

export interface LeaderboardEntry {
  rank: number
  user_id: string
  display_name: string | null
  elapsed_secs: number
  levels_found: number
  score: number
  completed: boolean
  is_me: boolean
  pyramid_found: Record<string, string> | null
  mode: string
}

export async function fetchDailyLeaderboard(date: string, mode?: string): Promise<LeaderboardEntry[]> {
  const myId = await getUserId()
  let q = supabase
    .from('daily_results')
    .select('user_id, elapsed_secs, levels_found, score, completed, pyramid_found, mode, profiles(display_name)')
    .eq('date', date)
  if (mode) q = q.eq('mode', mode)
  const { data, error } = await q
    .order('score', { ascending: false })
    .order('elapsed_secs', { ascending: true })
    .order('created_at', { ascending: true })  // tiebreaker : premier qui finit gagne
    .limit(20)
  if (error) { console.error('fetchDailyLeaderboard:', error); return [] }
  const rows = data ?? []
  // Olympic ranking : 2 joueurs avec même (score, elapsed_secs) → même rang,
  // le suivant saute (1, 1, 3, 4...). created_at est seulement un tiebreaker
  // d'ordre d'affichage, pas de rang.
  const ranks: number[] = []
  rows.forEach((row, i) => {
    if (i > 0) {
      const prev = rows[i - 1]
      if (prev.score === row.score && prev.elapsed_secs === row.elapsed_secs) {
        ranks.push(ranks[i - 1])
        return
      }
    }
    ranks.push(i + 1)
  })
  return rows.map((row, i) => ({
    rank: ranks[i],
    user_id: row.user_id,
    display_name: (row.profiles as unknown as { display_name: string | null } | null)?.display_name ?? null,
    elapsed_secs: row.elapsed_secs,
    levels_found: row.levels_found,
    score: row.score,
    completed: row.completed,
    is_me: row.user_id === myId,
    pyramid_found: row.pyramid_found as Record<string, string> | null,
    mode: (row as { mode?: string }).mode ?? 'classic',
  }))
}

// ─── Classement Semaine / Mois ───────────────────────────────────────────────

export type LeaderboardPeriod = 'week' | 'month'
export type StatsPeriod = 'week' | 'month' | 'all'

export interface AggregateLeaderboardEntry {
  rank: number
  user_id: string
  display_name: string | null
  points: number
  top1: number
  top2: number
  top3: number
  total_played: number
  weekly_bonus: number
  month_wins: number
  is_me: boolean
}

// period : 'week' (lundi-dimanche en cours) ou 'month' (mois en cours).
// Pour 'month', les points incluent un bonus +5/+3/+1 pour le top1/2/3 de
// chaque semaine TERMINÉE appartenant au mois.
// Source : RPC SQL `top_aggregated_players` (voir supabase_migration_leaderboard.sql).
export async function fetchAggregateLeaderboard(
  period: LeaderboardPeriod = 'month',
  lim = 10
): Promise<AggregateLeaderboardEntry[]> {
  const myId = await getUserId()
  const { data, error } = await supabase.rpc('top_aggregated_players', {
    period,
    lim,
  })
  if (error) { console.error('fetchAggregateLeaderboard:', error); return [] }
  return ((data as Array<{
    rank: number
    user_id: string
    display_name: string | null
    points: number
    top1: number
    top2: number
    top3: number
    total_played: number
    weekly_bonus: number
    month_wins: number
  }>) ?? []).map((row) => ({
    rank: row.rank,
    user_id: row.user_id,
    display_name: row.display_name,
    points: row.points,
    top1: row.top1,
    top2: row.top2,
    top3: row.top3,
    total_played: row.total_played,
    weekly_bonus: row.weekly_bonus ?? 0,
    month_wins: row.month_wins ?? 0,
    is_me: row.user_id === myId,
  }))
}

// ─── Profil détaillé d'un joueur ─────────────────────────────────────────────

export interface PlayerProfile {
  display_name: string | null
  daily_played: number
  top1: number
  top2: number
  top3: number
  week_wins: number
  month_wins: number
  points_all_time: number
  longest_word: string | null
  fastest_complete_secs: number | null
}

export async function fetchPlayerProfile(userId: string): Promise<PlayerProfile | null> {
  const { data, error } = await supabase.rpc('player_profile_stats', { uid: userId })
  if (error) { console.error('fetchPlayerProfile:', error); return null }
  const row = (data as PlayerProfile[] | null)?.[0]
  return row ?? null
}

// ─── Mes stats agrégées (pour la section "Vous" du classement) ───────────────

export interface MyAggregateStats {
  rank: number | null  // null si pas encore classé (0 podium)
  points: number
  top1: number
  top2: number
  top3: number
  total_played: number
  total_ranked: number  // nombre total de joueurs avec ≥ 1 podium
  weekly_bonus: number
}

export async function fetchMyAggregateStats(period: StatsPeriod = 'month'): Promise<MyAggregateStats | null> {
  const myId = await getUserId()
  if (!myId) return null
  const { data, error } = await supabase.rpc('my_aggregate_stats', {
    my_id: myId,
    period,
  })
  if (error) { console.error('fetchMyAggregateStats:', error); return null }
  const row = (data as MyAggregateStats[] | null)?.[0]
  if (!row) return null
  return {
    rank: row.rank ?? null,
    points: row.points ?? 0,
    top1: row.top1 ?? 0,
    top2: row.top2 ?? 0,
    top3: row.top3 ?? 0,
    total_played: row.total_played ?? 0,
    total_ranked: row.total_ranked ?? 0,
    weekly_bonus: row.weekly_bonus ?? 0,
  }
}

// ─── Bilan annuel du joueur (voir lib/yearRecap.ts) ──────────────────────────

export interface YearStats {
  played: number
  words: number
  soloWords: number            // mots que personne d'autre n'a trouvés ce jour-là
  longWords: number            // mots différents de 8L+
  completed: number
  beatenPct: number | null     // null = jamais joué contre personne
  playSecs: number
  favoriteHour: number | null  // heure de Paris
  rival: { name: string; days: number; ahead: number } | null
}

interface YearRow {
  user_id: string
  date: string
  mode: string
  score: number
  elapsed_secs: number | null
  completed: boolean
  found_words: string[] | null
  created_at: string
  profiles: { display_name: string | null } | null
}

const PAGE = 1000            // plafond de lignes par requête PostgREST
const MIN_RIVAL_DAYS = 5     // en dessous, parler de rivalité n'a pas de sens

// Calculé côté client : la table est lisible par tous et le résultat est mis en cache,
// une RPC dédiée ne se justifie pas. Même ordre que les RPC de classement :
// (score desc, elapsed asc) par (date, mode).
export async function fetchMyYearStats(year: number): Promise<YearStats | null> {
  const myId = await getUserId()
  if (!myId) return null

  const all: YearRow[] = []
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from('daily_results')
      .select('user_id, date, mode, score, elapsed_secs, completed, found_words, created_at, profiles(display_name)')
      .gte('date', `${year}-01-01`).lte('date', `${year}-12-31`)
      .order('id').range(offset, offset + PAGE - 1)
    if (error) { console.error('fetchMyYearStats:', error); return null }
    all.push(...(data as unknown as YearRow[]))
    if (data.length < PAGE) break
  }
  return computeYearStats(all, myId)
}

export function computeYearStats(all: YearRow[], myId: string): YearStats | null {
  const mine = all.filter((r) => r.user_id === myId)
  if (!mine.length) return null
  const byDay = new Map<string, YearRow[]>()
  for (const r of all) {
    const key = `${r.date}|${r.mode}`
    const day = byDay.get(key)
    if (day) day.push(r)
    else byDay.set(key, [r])
  }
  const beats = (a: YearRow, b: YearRow) =>
    a.score > b.score || (a.score === b.score && (a.elapsed_secs ?? 0) < (b.elapsed_secs ?? 0))
  const hourFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' })

  let words = 0, soloWords = 0, completed = 0, playSecs = 0, beaten = 0, faced = 0
  const longWords = new Set<string>()
  const hours = new Map<number, number>()
  const duels = new Map<string, { name: string; shared: number; ahead: number; behind: number }>()

  for (const me of mine) {
    const others = (byDay.get(`${me.date}|${me.mode}`) ?? []).filter((r) => r.user_id !== myId)
    const day = [me, ...others]
    const rank = (r: YearRow) => day.filter((o) => beats(o, r)).length
    const myRank = rank(me)
    const othersWords = new Set(others.flatMap((o) => o.found_words ?? []))

    for (const w of me.found_words ?? []) {
      words++
      if (w.length >= 8) longWords.add(w)
      if (others.length > 0 && !othersWords.has(w)) soloWords++
    }
    for (const o of others) {
      faced++
      const iWin = beats(me, o)
      if (iWin) beaten++
      const name = o.profiles?.display_name
      if (!name || name === me.profiles?.display_name) continue // autre profil du même joueur
      const duel = duels.get(o.user_id) ?? { name, shared: 0, ahead: 0, behind: 0 }
      duel.shared++
      if (Math.abs(rank(o) - myRank) === 1) duel[iWin ? 'ahead' : 'behind']++
      duels.set(o.user_id, duel)
    }
    // Speedle/Ruddle sont toujours `completed` sans avoir de pyramide.
    if (me.completed && me.mode !== 'speedle' && me.mode !== 'ruddle') completed++
    playSecs += me.elapsed_secs ?? 0
    const hour = Number(hourFmt.format(new Date(me.created_at)))
    hours.set(hour, (hours.get(hour) ?? 0) + 1)
  }

  // Rival = joueur qui finit le plus souvent juste devant ou juste derrière moi, en
  // PROPORTION des jours joués ensemble : en nombre brut, ce serait toujours le plus assidu.
  const closeness = (d: { shared: number; ahead: number; behind: number }) => (d.ahead + d.behind) / d.shared
  const rival = [...duels.values()]
    .filter((d) => d.shared >= mine.length / 3 && d.ahead + d.behind >= MIN_RIVAL_DAYS)
    .sort((a, b) => closeness(b) - closeness(a))[0]

  return {
    played: mine.length,
    words,
    soloWords,
    longWords: longWords.size,
    completed,
    beatenPct: faced > 0 ? Math.round((100 * beaten) / faced) : null,
    playSecs,
    favoriteHour: [...hours.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    rival: rival ? { name: rival.name, days: rival.ahead + rival.behind, ahead: rival.ahead } : null,
  }
}

// ─── Record d'un mode (pour la carte d'accueil) ──────────────────────────────

export interface ModeRecord {
  display_name: string | null
  score: number
  elapsed_secs: number
  date: string
}

// Renvoie le record (meilleur score, défi complété) pour un mode donné, all-time.
export async function fetchModeRecord(modeId: string): Promise<ModeRecord | null> {
  const { data, error } = await supabase
    .from('daily_results')
    .select('score, elapsed_secs, date, profiles(display_name)')
    .eq('mode', modeId)
    .eq('completed', true)
    .order('score', { ascending: false })
    .order('elapsed_secs', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) { console.error('fetchModeRecord:', error); return null }
  if (!data) return null
  return {
    display_name: (data.profiles as unknown as { display_name: string | null } | null)?.display_name ?? null,
    score: data.score,
    elapsed_secs: data.elapsed_secs,
    date: data.date,
  }
}

// Renvoie le record du défi du JOUR (date + mode précis) : meilleur score,
// tiebreaker temps ASC puis created_at ASC. Si personne n'a joué encore, renvoie null.
export async function fetchDailyRecord(date: string, modeId: string): Promise<ModeRecord | null> {
  const { data, error } = await supabase
    .from('daily_results')
    .select('score, elapsed_secs, date, profiles(display_name)')
    .eq('date', date)
    .eq('mode', modeId)
    .order('score', { ascending: false })
    .order('elapsed_secs', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()
  if (error) { console.error('fetchDailyRecord:', error); return null }
  if (!data) return null
  return {
    display_name: (data.profiles as unknown as { display_name: string | null } | null)?.display_name ?? null,
    score: data.score,
    elapsed_secs: data.elapsed_secs,
    date: data.date,
  }
}

// ─── Player stats ─────────────────────────────────────────────────────────────

export interface PlayerStats {
  games_played: number
  total_score: number
  total_words_found: number
  total_letters_found: number
  words_by_length: Record<string, number>
  longest_word: string | null
  daily_played: number
  daily_completed: number
  daily_streak: number
  best_daily_streak: number
  best_daily_score: number
  fastest_complete_secs: number | null
  total_pyramid_levels: number
  free_games_played: number
  best_free_score: number
  challenges_played: number
  challenges_won: number
}

export async function fetchMyStats(): Promise<PlayerStats | null> {
  const myId = await getUserId()
  if (!myId) return null
  const { data, error } = await supabase
    .from('player_stats')
    .select('*')
    .eq('user_id', myId)
    .single()
  if (error) { console.error('fetchMyStats:', error); return null }
  return data as PlayerStats
}

// ─── Normal game results ──────────────────────────────────────────────────────

export interface GameResultPayload {
  seed: string
  score: number
  foundWords: string[]
  minLetters: number
  durationSecs: number
}

export async function submitGameResult(payload: GameResultPayload): Promise<void> {
  const userId = await ensureAuth()
  const display_name = localStorage.getItem('griddle:display_name') ?? null
  const { error } = await supabase.from('game_results').insert({
    user_id: userId,
    display_name,
    seed: payload.seed,
    score: payload.score,
    found_words: payload.foundWords,
    min_letters: payload.minLetters,
    duration_secs: payload.durationSecs,
  })
  if (error) console.error('submitGameResult:', error)
}

