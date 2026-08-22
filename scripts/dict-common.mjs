// Règles de normalisation partagées entre le dico de génération (build-dict.mjs)
// et le dico de validation (build-valid-dict.mjs). Les deux fichiers doivent
// normaliser à l'identique, sinon un mot du dico de validation serait introuvable
// sur une grille (le jeu ne manipule que des lettres a-z sans accent).

export const VALID_CHARS = /^[a-z]{3,10}$/

// Mots anglais sans équivalent français qui passent les filtres automatiques
export const BLOCKLIST = new Set([
  // 3-5L
  'about', 'same',
  // 6L+
  'reader', 'butter', 'golden', 'ground', 'please', 'damage', 'escape',
  'events', 'finish', 'hunter', 'issues', 'living', 'matter', 'rocket',
  'sample', 'spring', 'switch', 'update', 'system', 'desire',
])

// Vrais mots français absents des DEUX sources (dico de génération + liste
// externe an-array-of-french-words) : emprunts récents, sports, néologismes
// installés. Injectés dans le seul dico de VALIDATION — ils restent hors
// génération, donc ne changent aucune grille, passée ou future.
// Miroir manuel de BLOCKLIST : c'est ici que se corrige un vrai mot refusé
// (cf. `isoloir`, 13/08), jamais en assouplissant build-dict.mjs.
export const ALLOWLIST = new Set([
  'padel', // sport de raquette — absent des deux sources (ajouté 22/08/2026)
])

export function removeAccents(str) {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '')
}

// Nom propre : première lettre majuscule (et le caractère a une casse).
export function isProperNoun(word) {
  return word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase()
}
