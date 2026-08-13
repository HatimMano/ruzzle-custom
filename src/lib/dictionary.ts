// Deux dicos, deux métiers (ADR 2026-08-13) :
//   - words_fr.txt       → GÉNÉRATION (trie) : choix des grilles, mots d'une grille.
//     Filtré par fréquence pour garder les grilles calibrées sur du vocabulaire connu.
//   - words_fr_valid.txt → VALIDATION (wordSet) : ce que le joueur a le droit de saisir.
//     Surensemble du précédent, le plus permissif possible.
// Le serveur applique exactement la même séparation (supabase/functions/submit_daily).
let wordSet: Set<string> | null = null
let loadPromise: Promise<Set<string>> | null = null

// Trie pour lookup de préfixes (optimisation de la génération)
export class Trie {
  children: Map<string, Trie> = new Map()
  isWord = false

  insert(word: string) {
    let node: Trie = this
    for (const ch of word) {
      if (!node.children.has(ch)) node.children.set(ch, new Trie())
      node = node.children.get(ch)!
    }
    node.isWord = true
  }

  hasPrefix(prefix: string): boolean {
    let node: Trie = this
    for (const ch of prefix) {
      if (!node.children.has(ch)) return false
      node = node.children.get(ch)!
    }
    return true
  }

  isValidWord(word: string): boolean {
    let node: Trie = this
    for (const ch of word) {
      if (!node.children.has(ch)) return false
      node = node.children.get(ch)!
    }
    return node.isWord
  }
}

let trie: Trie | null = null

async function fetchWords(url: string): Promise<string[]> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`dict_fetch_failed_${res.status}_${url}`)
  const text = await res.text()
  return text.split('\n').filter(w => w.length >= 3 && w.length <= 10)
}

export async function loadDictionary(): Promise<Set<string>> {
  if (wordSet) return wordSet
  if (loadPromise) return loadPromise

  loadPromise = Promise.all([
    fetchWords('/words_fr.txt'),
    fetchWords('/words_fr_valid.txt'),
  ]).then(([genWords, validWords]) => {
    trie = new Trie()
    for (const w of genWords) trie.insert(w)
    wordSet = new Set(validWords)
    return wordSet
  })

  return loadPromise
}

// Mots bonus hors dictionnaire (ex : "donkey" pour le mode anniversaire Taha).
// Insérés dans le wordSet ET le trie pour être trouvables + validés à la saisie.
// Les deux dicos sont testés séparément : un mot bonus peut très bien exister dans
// la validation sans être dans la génération (il ne sortirait alors pas dans les
// mots de la grille), et inversement.
export function addBonusWords(words: string[]): void {
  if (!wordSet || !trie) return
  for (const w of words) {
    const lower = w.toLowerCase()
    if (!wordSet.has(lower)) wordSet.add(lower)
    if (!trie.isValidWord(lower)) trie.insert(lower)
  }
}

export function isValidWord(word: string): boolean {
  if (!wordSet) return false
  return wordSet.has(word.toLowerCase())
}

export function getTrie(): Trie | null {
  return trie
}

// Trie construit depuis le dico de VALIDATION, restreint aux lettres d'une grille.
// Sert à lister TOUS les mots acceptables sur une grille (le trie de génération, lui,
// ignore volontairement les mots rares — il ne doit servir qu'à choisir la grille).
// On ne construit pas un trie complet des 201k mots : mesuré à ~75 Mo de heap, à
// éviter sur mobile. Filtrer d'abord sur les ≤16 lettres de la grille ramène le
// travail à ~25k mots, soit ~20 ms et un trie jetable.
export function trieForLetters(letters: Set<string>): Trie | null {
  if (!wordSet) return null
  const restricted = new Trie()
  outer: for (const w of wordSet) {
    for (let i = 0; i < w.length; i++) {
      if (!letters.has(w[i])) continue outer
    }
    restricted.insert(w)
  }
  return restricted
}

// Mots à afficher pour une grille : ceux que la génération y a trouvés, plus ceux
// que le joueur a validés. Depuis la séparation des dicos, un mot trouvé peut être
// valide sans appartenir au dico de génération — sans cette union il disparaîtrait
// de la liste des mots et gonflerait les % au-delà de 100.
export function gridWordUniverse(validWords: Set<string>, foundWords: string[]): Set<string> {
  if (foundWords.every(w => validWords.has(w))) return validWords
  return new Set([...validWords, ...foundWords])
}
