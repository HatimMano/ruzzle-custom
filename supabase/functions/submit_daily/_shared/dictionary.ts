// Trie pour validation préfixe pendant la génération de grille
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

  isValidWord(word: string): boolean {
    let node: Trie = this
    for (const ch of word) {
      const next = node.children.get(ch)
      if (!next) return false
      node = next
    }
    return node.isWord
  }
}

let cache: { wordSet: Set<string>; trie: Trie } | null = null

const BASE = 'https://ruzzle-custom.vercel.app'

async function fetchWords(url: string): Promise<string[]> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`dict_fetch_failed_${res.status}`)
  const text = await res.text()
  return text.split('\n').filter((w) => w.length >= 3 && w.length <= 10)
}

// Deux dicos, mêmes rôles que côté client (ADR 2026-08-13) :
//   - words_fr.txt       → trie, uniquement pour régénérer la grille du jour
//   - words_fr_valid.txt → wordSet, la seule référence pour valider un mot soumis
// Ce sont les fichiers servis au client : toute divergence = mot accepté à l'écran
// puis ignoré au scoring. Override via DICT_URL / DICT_VALID_URL si le domaine bouge.
// Caché en mémoire pour la durée de vie de l'isolate Deno.
export async function loadDictionary(): Promise<{ wordSet: Set<string>; trie: Trie }> {
  if (cache) return cache
  const genUrl = Deno.env.get('DICT_URL') ?? `${BASE}/words_fr.txt`
  const validUrl = Deno.env.get('DICT_VALID_URL') ?? `${BASE}/words_fr_valid.txt`
  const [genWords, validWords] = await Promise.all([fetchWords(genUrl), fetchWords(validUrl)])
  const wordSet = new Set(validWords)
  const trie = new Trie()
  for (const w of genWords) trie.insert(w)
  cache = { wordSet, trie }
  return cache
}
