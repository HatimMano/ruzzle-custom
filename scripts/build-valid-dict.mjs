/**
 * Génère public/words_fr_valid.txt = le dico de VALIDATION.
 *
 * Deux dicos, deux métiers (cf. ADR 2026-08-13) :
 *   - words_fr.txt       (build-dict.mjs)      → GÉNÉRATION : choix des grilles,
 *     liste des mots de la grille, dénominateur des %. Filtré par fréquence pour
 *     que les grilles restent calibrées sur du vocabulaire connu.
 *   - words_fr_valid.txt (ce script)           → VALIDATION : ce qu'un joueur a le
 *     droit de saisir. Doit être le plus permissif possible — un vrai mot refusé
 *     est la seule erreur qui se voit.
 *
 * Union de :
 *   - public/words_fr.txt (dico de génération courant) → zéro régression
 *   - an-array-of-french-words (MIT, ~336k mots, dérivé de la word list Letterpress)
 *
 * Ce script NE touche PAS words_fr.txt : enrichir la validation ne doit jamais
 * modifier les grilles (même date = même grille, y compris rétroactivement).
 *
 * Usage : node scripts/build-valid-dict.mjs
 */

import { readFile, writeFile, stat } from 'fs/promises'
import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import { VALID_CHARS, BLOCKLIST, ALLOWLIST, removeAccents, isProperNoun } from './dict-common.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const GEN_DICT = path.join(__dirname, '..', 'public', 'words_fr.txt')
const OUT = path.join(__dirname, '..', 'public', 'words_fr_valid.txt')

const URL_FR_WORDS = 'https://raw.githubusercontent.com/words/an-array-of-french-words/master/index.json'
const CACHE = '/tmp/an-array-of-french-words.json'

async function ensureSource() {
  try {
    await stat(CACHE)
    console.log('Source en cache local, on saute le téléchargement.')
    return
  } catch {}
  console.log('Téléchargement de an-array-of-french-words (~4,5 Mo)...')
  execSync(`curl -sSL "${URL_FR_WORDS}" -o "${CACHE}"`)
}

const words = new Set()

// 1) Le dico de génération courant, tel quel : tout mot accepté aujourd'hui
//    doit rester accepté demain.
const genRaw = await readFile(GEN_DICT, 'utf8')
const genWords = genRaw.split('\n').filter((w) => VALID_CHARS.test(w))
for (const w of genWords) words.add(w)
console.log(`Dico de génération : ${genWords.length} mots`)

// 2) La liste exhaustive
await ensureSource()
const list = JSON.parse(await readFile(CACHE, 'utf8'))
console.log(`Liste externe : ${list.length} entrées brutes`)

let added = 0
let skippedProper = 0
let skippedShape = 0
let skippedBlocklist = 0

for (const raw of list) {
  if (!raw) continue
  if (isProperNoun(raw)) { skippedProper++; continue }
  const norm = removeAccents(raw).toLowerCase()
  if (!VALID_CHARS.test(norm)) { skippedShape++; continue }
  if (BLOCKLIST.has(norm)) { skippedBlocklist++; continue }
  if (words.has(norm)) continue
  words.add(norm)
  added++
}

console.log(`Ajoutés : ${added}`)
console.log(`Ignorés — nom propre : ${skippedProper} | hors 3-10L a-z : ${skippedShape} | blocklist : ${skippedBlocklist}`)

// 3) Allowlist manuelle : vrais mots absents des deux sources ci-dessus.
//    Après la boucle, donc jamais annulée par la BLOCKLIST.
let addedManual = 0
for (const w of ALLOWLIST) {
  if (!VALID_CHARS.test(w)) throw new Error(`ALLOWLIST : "${w}" hors format 3-10L a-z`)
  if (words.has(w)) continue
  words.add(w)
  addedManual++
}
console.log(`Allowlist manuelle : ${addedManual} ajoutés (${ALLOWLIST.size} déclarés)`)

const sorted = [...words].sort()
await writeFile(OUT, sorted.join('\n'), 'utf8')
console.log(`✓ Total : ${sorted.length} mots écrits dans public/words_fr_valid.txt`)

// Garde-fou : le dico de validation doit contenir le dico de génération.
const missing = genWords.filter((w) => !words.has(w))
if (missing.length > 0) {
  console.error(`✗ ${missing.length} mots du dico de génération absents de la validation !`, missing.slice(0, 10))
  process.exit(1)
}
console.log('✓ Le dico de validation contient bien tout le dico de génération.')
