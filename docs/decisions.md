# Decision log (ADR)

Format : Architecture Decision Records. Chaque entrée capture une décision technique non-triviale avec son contexte. Lecture chronologique du bas vers le haut (le plus récent en haut).

Format type :
```
## YYYY-MM-DD — Titre court
**Trigger** : ce qui a déclenché le besoin
**Options envisagées** : a, b, c (pros/cons brefs)
**Choix** : laquelle
**Pourquoi** : raisons techniques
**Tradeoffs assumés** : ce qu'on accepte de payer
**À surveiller** : pièges, dépendances qui peuvent casser
```

---

## 2026-12-26 — Nouvel An : pyramide 3→9L et bilan annuel personnel

**Trigger** : la grille du 01/01 contient plusieurs 9L, autant les exploiter ; et
profiter de l'occasion pour montrer à chacun son année 2026.

**Options envisagées (rival)** :
- a. Duel sur tous les jours communs : favorise le joueur le plus assidu.
- b. Semaines gagnées aux points, ou écart de points sur l'année : souvent à sens
  unique (14-0) ou sans confrontation directe.
- c. Jours où les deux se suivent au classement du jour, en proportion des jours communs.

**Choix** : c pour le rival ; bilan calculé côté client, sans SQL ; affiché tout
janvier (fin du premier défi, puis bouton d'accueil) et pas seulement le 1er.

**Pourquoi** : `daily_results` est lisible par tous et ne pèse que ~1 Mo pour l'année,
une RPC imposerait une migration manuelle pour un écran d'un mois. Les stats déjà
visibles depuis l'accueil ou le classement (podiums, record, série, mot le plus long)
sont écartées. Une pyramide 3→9 vaut 39 points au lieu de 27 ; 9L possibles :
RÉVEILLON, VERMILLON, NORMATIVE, BONNETIER.

**À surveiller** : `pyramidLengths` doit être identique client et serveur. Au-delà de
~10 000 lignes par an, passer le calcul en RPC.

---

## 2026-12-26 — Départage pyramide : temps du dernier créneau, plus celui de l'abandon

**Trigger** : deux joueurs trouvent 3L→7L mais pas le 8L. Le premier à cliquer
« Abandonner » gagnait, même s'il avait trouvé ses 5 mots après l'autre : chercher
plus longtemps le mot manquant faisait perdre des places.

**Options envisagées** :
- a. Nouvelle colonne `last_slot_secs` + tri modifié dans l'API et les 4 fenêtres de
  rang des RPC : garde les deux temps, mais migration SQL et deploy edge.
- b. Le client envoie comme `elapsedSecs` l'instant du dernier créneau rempli.

**Choix** : b.

**Pourquoi** : tous les classements (jour, semaine, mois) trient déjà sur
`elapsed_secs`. Changer la valeur à la source les corrige tous, sans SQL ni edge. Une
pyramide complète n'est pas affectée : son dernier créneau est la fin de partie.
L'instant est persisté dans la session (`lastSlotAt`), sinon un refresh le perdrait.

**Tradeoffs assumés** : le temps affiché pour un abandon n'est plus la durée totale
jouée. Aucun créneau rempli = temps total. Triddle n'est pas concerné (3 grilles
chronométrées). Les résultats passés ne sont pas recalculés, l'instant du dernier mot
n'ayant jamais été stocké.

**À surveiller** : le jour de la mise en ligne mélange les deux règles.

---

## 2026-12-26 — Grille spéciale Nouvel An (01/01/2027)

**Trigger** : demande d'une grille spéciale pour le 1er janvier, un vendredi, donc
sur un Pyramiddle ordinaire.

**Options envisagées** :
- a. RÉVEILLON + JANVIER + BONNE + ANNÉE : 275 mots seulement (plafond 5 mots de 8L+).
- b. JANVIER + BONNE + ANNÉE + VŒUX : 315 mots, mais 8 mots de 8L+ et aucun mot du
  thème au créneau sommet.
- c. RÉVEILLON + BONNE + ANNÉE + SANTÉ.

**Choix** : c, en mode dédié `nouvel-an-2027-01-01` mirroré côté serveur (même
mécanique que l'anniversaire Bad, cf. ADR 22/08).
```
V E L D     RÉVEILLON : C2→B1→A1→A2→B2→C1→D2→D3→C4
E I R L     BONNE     : D4→D3→C4→B3→A2
T N M O     ANNÉE     : B4→C4→B3→A2→B1
S A N B     SANTÉ     : A4→B4→B3→A3→A2
```

**Pourquoi** : RÉVEILLON (9L) occupe le sommet, le thème se joue donc jusqu'en haut
de la pyramide. 330 mots au dico de génération dont 5 de 8L+, soit le
`maxWordsAtCap` de `classicMode` ; 358 au dico de validation, dont 11 de 8L+. Une
variante à 429 mots a été écartée : 8 mots de 8L+, trop facile. Les quatre mots
sont dans les deux dicos, donc aucun mot bonus.

**`celebrationFor(modeId)`** remplace la lecture directe de `BIRTHDAY_AGE` dans
HomeScreen et DailyResultsScreen : l'habillage festif supposait un âge (« Happy N »,
🎂). Le rendu des anniversaires est inchangé.

**À surveiller** : grille fixe, donc les deux `NEW_YEAR_GRID_LETTERS` doivent rester
identiques. Front ET edge function doivent être en ligne avant le 01/01 à 00:00 :
sans l'edge, toutes les soumissions du jour partent en `mode_mismatch`.

---

## 2026-08-22 — Anniversaire Bad : grille fixe sur le Spinddle du 23/08 + allowlist dico

**Trigger** : Bad (n°1 all-time) a 30 ans le 23/08, qui tombe sur le Spinddle du
cycle dominical. Demande : pas de mode inédit, juste le message d'intro habituel,
un clin d'œil, et PETANQUE + PADEL plaçables sur la grille.

**Options envisagées** :
- a. Garder `id: 'spinddle'` et n'ajouter qu'un `intro` daté → client-only, aucun
  deploy edge. Mais la modale est gatée sur `griddle:intro_seen:${mode.id}` :
  tous ceux qui ont joué le Spinddle du 09/08 ont déjà la clé, **personne ne
  verrait le message**.
- b. Champ `celebrationId` optionnel découplant la clé d'intro de l'id du mode →
  résout l'affichage, toujours client-only. Suffisait tant qu'on ne touchait pas
  la grille.
- c. Mode dédié `birthday-bad-2026-08-23` mirroré côté serveur.

**Choix** : c. b avait été retenu, puis abandonné dès l'ajout de PETANQUE/PADEL.

**Pourquoi** : une grille figée oblige le serveur à générer la même grille
(`mode.generate(date, trie)` côté `submit_daily`). Dès qu'un deploy de l'edge
function est de toute façon requis, l'id dédié devient le choix propre : il
isole la grille fixe sur la seule date du 23/08 au lieu de polluer
`spinddleMode` pour tous ses dimanches futurs. La rotation dominicale n'est pas
décalée — `SUNDAY_CYCLE` se calcule par arithmétique de date depuis `SUNDAY_REF`,
pas par consommation d'entrées (vérifié : 30/08 = Triddle, 06/09 = Ruddle).

**PADEL entre au dico de validation, pas en mot bonus** : il est absent des deux
sources (dico de génération ET an-array-of-french-words). Nouvel `ALLOWLIST` dans
[`scripts/dict-common.mjs`](../scripts/dict-common.mjs), miroir manuel de
`BLOCKLIST`, appliqué **après** la boucle d'import dans `build-valid-dict.mjs`
(sinon la blocklist pourrait l'annuler). Conséquences : rien à injecter dans
`MODE_BONUS_WORDS`, client et serveur ne peuvent pas diverger sur ce mot, et il
s'affiche normalement dans « Mots du jour ». Rebuild vérifié : +1 ligne exactement
(201 330 → 201 331), `words_fr.txt` intact, donc aucune grille passée ou future
n'est modifiée.

**Grille** (`scripts/optimize-birthday-taha.mjs`, 200k placements) :
```
E P Q U     PETANQUE : A2→A1→B1→B2→B3→A3→A4→B4
T A N E     PADEL    : A2→B2→C3→D2→D3
R I D O
S E L V
```
473 mots au dico de validation, pyramide 3→8 complétable à tous les étages,
PETANQUE occupe le créneau sommet. 4 mots de 8L au dico de génération = pile la
bande `minWordsAtCap: 2` / `maxWordsAtCap: 5` de Spinddle, donc la grille reste
calibrée comme un vrai Spinddle malgré le figeage.

**Pas de masquage de l'onglet « Mots du jour »** : le précédent Ay (30/07) le
masquait parce que la grille avait été **remplacée en cours de journée**, donc
des joueurs du matin pouvaient lire les mots d'une grille qu'ils n'avaient pas
jouée. Rien de tel ici — l'onglet reste ouvert, les mots se découvrent après coup
comme d'habitude.

**Tradeoffs assumés** : un id de mode de plus dans `daily_results` (comme chaque
anniversaire) ; les 10 mots de 8L au dico de validation rendent le créneau sommet
un peu plus accessible qu'un Spinddle moyen — assumé un jour d'anniversaire, et
Spinddle départage de toute façon à `elapsed_secs`.

**À surveiller** : la grille étant fixe, **toute divergence client ↔ serveur
rejette 100 % des soumissions du jour**. Les deux `BAD_GRID_LETTERS` doivent
rester identiques au caractère près. Déployer `words_fr_valid.txt` (Vercel) AVANT
l'edge function : celle-ci fetch le dico sur le site déployé, un `padel` absent
côté front le ferait refuser par le serveur.

---

## 2026-08-16 — L'ex-aequo du jour donne les mêmes points aux deux joueurs

**Trigger** : le 15/08, Bad et Ay finissent tous les deux à 27 pts / 25s. L'onglet
Jour affiche bien 🥇 + `+3` aux deux, mais le classement Semaine ne comptait que
**7 top1** au lieu de 8 et Ay était crédité de 8 points au lieu de 9.

**Diagnostic** : le classement Jour est calculé côté client ([`api.ts`](../src/lib/api.ts))
en olympic ranking sur `(score, elapsed_secs)`. Les RPC d'agrégat, elles, rangeaient
avec `rank() over (... order by score desc, elapsed_secs asc, created_at asc)` —
`created_at` **dans la fenêtre de rang** rend toute égalité impossible : le 2e
ex-aequo tombe mécaniquement en rang 2 et touche +2. Le front promettait +3, la DB
en versait 2. 4 occurrences : `top_aggregated_players` (×2, dont le calcul des mois
remportés), `my_aggregate_stats`, `player_profile_stats`.

**Options envisagées** :
- (a) retirer `created_at` des 4 `rank()` → la DB s'aligne sur le front.
- (b) l'inverse : « premier arrivé gagne », remettre `created_at` partout et
  supprimer l'olympic ranking du client.

**Choix** : (a).

**Pourquoi** : la règle de game design était déjà actée et documentée (CLAUDE.md
« `created_at` sert seulement à l'ordre d'affichage, pas au rang »), c'est le SQL
qui n'avait pas suivi. Et surtout le joueur *voit* `+3` à l'écran — la DB doit
tenir cette promesse. (b) reviendrait à départager sur l'heure d'envoi, ce qui
avantage arbitrairement le lève-tôt à performance strictement identique.

**Tradeoffs assumés** : correction **rétroactive**. Rien n'est stocké — les points
sont recalculés à la volée depuis `daily_results` — donc tout l'historique bascule
d'un coup. 5 jours-mode concernés sur 157 all-time : 04/05, 18/06, 30/06, 01/08,
15/08 ; chacun redistribue +1 point. Vérifié après application : semaine à 8 top1
(Ay 8→9 pts, passe de rang 3 à rang 2 devant Bad), mois Ay 28→29 et Taha M 13→14.
Aucun bonus hebdo ni `month_wins` ne bouge sur ces 5 cas.

**À surveiller** : `created_at` reste légitimement dans le `.order()` de
`fetchDailyLeaderboard` — c'est l'ordre d'affichage entre deux ex-aequo, pas le
rang. Ne pas le laisser réapparaître dans un `rank()` (garde-fou en commentaire en
tête de [`supabase_migration_leaderboard.sql`](../supabase_migration_leaderboard.sql)).
Ce fichier SQL n'est joué par aucune migration CLI : il s'applique à la main (SQL
editor ou Management API `/database/query`) — le fichier commité peut donc diverger
de la prod si on oublie de l'exécuter.

---

## 2026-08-13 — Séparer le dico de validation du dico de génération

**Trigger** : `isoloir` refusé alors qu'il est parfaitement français. Diagnostic :
il EST dans Lexique383 (`NOM`, `freqlivres = 0.14`) mais tombe sous le seuil de
fréquence de `build-dict.mjs` (0.5 à 7L, 1.0 à 8-10L). Le fix du 21/05 avait fait
bypasser ce seuil **aux verbes uniquement** → les trous restants sont
structurellement les **noms et adjectifs**. Simulation d'un build sans filtre
fréquence : **16 267 mots de Lexique** bloqués par la seule fréquence, dont
`dinosaure`, `arbitrages`, `recruteurs`, `orientable`, `incomprise`. Pas un cas
isolé donc, un robinet ouvert (~1 plainte tous les 2 jours).

**Cause racine** : un seul fichier servait deux métiers contradictoires — valider
la saisie du joueur (doit être **permissif** : un vrai mot refusé est la seule
erreur qui se voit) et générer/qualifier les grilles + lister les mots ratés (doit
être **restrictif** : sinon grilles calibrées sur du vocabulaire inconnu et écran
de résultats illisible). Chaque réglage de seuil arbitrait entre les deux.

**Options envisagées** :
- a) Continuer à régler les seuils (7L → 0.1, utiliser `freqfilms2` en plus de
  `freqlivres` — `isoloir` y est à 0.58). 30 min, et on relance le cycle de patchs.
- b) Généraliser le bypass à toutes les catégories (toute forme dont le lemme est
  dans Lexique). Un seul dico, mais ça change le dico de **génération** → toutes
  les grilles futures changent, calibration difficulté à refaire
  (`maxWordsAtCap`, `minWordsForConfig`, contrainte Speedle 8L+), et les mots
  ratés se remplissent de `moujingues`/`épaufrasse`.
- c) **Deux lexiques séparés**.

**Choix** : c). `words_fr.txt` (inchangé) → génération ; `words_fr_valid.txt`
(nouveau) → validation, `union(dico actuel, an-array-of-french-words)` = **201 330
mots** (vs 153 709).

**Pourquoi** : le code s'y prêtait déjà — `index.ts` utilisait `trie` *uniquement*
pour `mode.generate()` et `wordSet` *uniquement* pour valider ; côté client
`isValidWord()` interroge le wordSet global, jamais les `validWords` de la grille.
Il a suffi d'alimenter les deux depuis deux fichiers. Conséquence clé : **les
grilles restent bit-à-bit identiques** et on peut enrichir la validation autant
qu'on veut sans jamais retoucher au game design. L'union (plutôt qu'un swap) donne
**zéro régression** : un swap sec aurait retiré 18 839 mots aujourd'hui acceptés.
Source MIT, dérivée de la word list Letterpress — donc pensée pour un jeu de
lettres. Vérifié : contient `isoloir`, `dinosaure`, `relogeas`, `notait`, `citait`,
`incomprise` (tout le backlog historique sauf `soulantes`, absent partout).

**Tradeoffs assumés** :
- +1,88 Mo brut / ~+457 Ko gzip au chargement (les deux fichiers, fetchés en parallèle).
- Le dico de validation contient du vocabulaire très rare (`turneps`, `mégisses`).
  Assumé : il ne sert **qu'**à valider, jamais à afficher ni à générer.
- Un mot validé peut ne pas appartenir au dico de génération → il manquerait dans
  la liste des mots de la grille et ferait dépasser les % de 100. D'où
  `gridWordUniverse()` (union mots de la grille + mots trouvés) sur les écrans de résultats.

**Correctif le jour même** : la première version laissait toutes les listes de mots
sur le dico de génération. Conséquence immédiatement visible — `isoloir` était
accepté en jeu mais absent de « Mots du jour ». Une liste qui ne contient pas un mot
qu'on vient de jouer est un bug, pas un choix de curation : les listes affichées
(mots du jour, mots ratés, dénominateur des %) passent donc au dico de validation via
`allGridWords()`. La **grille** reste choisie par le dico de génération — `generate()`
n'est pas touché, seul son `validWords` est recalculé après coup.
Coût contenu par une astuce : un trie complet des 201 330 mots pèse **~75 Mo de heap**
(mesuré), rédhibitoire sur mobile en plus du trie de génération (~56 Mo). On construit
donc un trie **restreint aux ≤16 lettres de la grille** — ~25k mots, ~20 ms, jetable.
Mesuré sur la grille du 13/08 : 139 → 144 mots affichés (`isoloir`, `isoloirs`,
`lissoir`, `irone`, `norois`) ; +14 le 14/08, +38 sur la BiGriddle du 16/08.
`allGridWords()` est **client-only** — le serveur ne lit que `grid`/`grids`.

**À surveiller** :
- **`build-dict.mjs` ne doit plus jamais être assoupli en réaction à un mot
  refusé** — c'est `build-valid-dict.mjs` qui répond à ça. Assouplir la génération
  change toutes les grilles.
- Injection des mots bonus anniversaire : client (`addBonusWords`) et serveur
  (`index.ts`) testent désormais les deux dicos **séparément**. S'ils divergent,
  le trie serveur diverge → la grille régénérée n'est plus celle des joueurs et
  tout le monde est rejeté. Les 3 mots actuels (`donkey`, `dreamtim`, `aymadeit`)
  sont absents des deux dicos, donc comportement inchangé.
- Ordre de déploiement **obligatoire** : front d'abord (le fichier doit être servi),
  edge function ensuite — elle fetch `words_fr_valid.txt` sur le site déployé et
  planterait en `dict_fetch_failed_404` sinon.

---

## 2026-08-09 — Avancer un mode dominical sans toucher au cycle

**Trigger** : le 09/08 devait être Speedle (cycle 5 semaines). Envie de jouer Spinddle
tout de suite — il n'était programmé que le 23/08, deux semaines après son ajout au code.

**Options envisagées** :
- a) **`SPECIAL_DATES['2026-08-09'] = spinddleMode`** — override ponctuel par date.
- b) **Permuter Speedle et Spinddle dans `SUNDAY_CYCLE`** — Spinddle passe en 3e position.
- c) **Décaler `SUNDAY_REF`** d'une semaine.

**Choix** : a).

**Pourquoi** : `SUNDAY_CYCLE` est un tableau indexé par offset de semaines depuis
`SUNDAY_REF` — **toute modification de son contenu ou de son ordre rejoue l'intégralité
du calendrier**, passé comme futur. b) aurait décalé les dimanches déjà annoncés
(16/08, 23/08…), c) aurait décalé les cinq. `SPECIAL_DATES` est justement le mécanisme
d'exception ponctuelle : consulté **avant** `isSunday()` dans `modeForDate`, il neutralise
un seul jour et laisse la rotation intacte derrière. Précédent : `'2026-05-17'` (premier
Triddle, override du BiGriddle dominical).

**Tradeoffs assumés** :
- **Speedle sauté ce tour-ci** — prochain le 13/09 au lieu du 09/08.
- **Spinddle joué deux fois en 15 jours** (09/08 override, puis 23/08 par le cycle).
  Acceptable : le mode était neuf, deux passages rapprochés servent son rodage.
- Conditions favorables : personne n'avait encore joué le 09/08 au moment du switch,
  donc pas de leaderboard mixte, pas besoin de `SEED_OVERRIDES` + `HIDE_WORDS_DATES`.

**À surveiller** :
- Le changement doit être fait **dans les deux `dailyModes.ts`** (client + `_shared`
  serveur). Le client seul → `mode_mismatch` HTTP 400 au submit, aucun score enregistré.
- `modeForDate` **serveur** ne connaît pas l'override d'URL `?mode=spinddle` (la liste
  ligne ~599 s'arrête à speedle). Sans effet le 09/08 puisque la date résout déjà vers
  Spinddle, mais un `?mode=spinddle` un autre jour serait rejeté au submit. Écart
  client/serveur préexistant, non corrigé ici.

---

## 2026-08-09 — `.git/index` clobbé par iCloud (incident, pas une décision)

**Trigger** : au moment de committer le switch Spinddle, `git status` annonçait ~58
fichiers stagés en **suppression** (tout `src/lib/`, `supabase/functions/`, `docs/`,
`CLAUDE.md`) alors qu'ils étaient intacts sur le disque, et les mêmes chemins
apparaissaient en `??` untracked. `git commit -a` aurait effacé la moitié du dépôt.

**Diagnostic** : `.git/index` faisait 4 320 o (réécrit le 09/08 à 03:19) et un fichier
`.git/index 2` de 9 984 o traînait à côté, daté du 31/07 16:28 — juste après le dernier
commit. Le suffixe « 2 » est la signature d'un **conflit de synchronisation iCloud**
(le Desktop est synchronisé) : iCloud a dupliqué puis tronqué l'index binaire de git.
Aucune opération git en cours (pas de rebase/merge), HEAD sain.

**Réparation** : `git reset` (mixed) — reconstruit l'index depuis HEAD **sans toucher au
worktree**. Après reset, il ne restait que les 3 fichiers réellement modifiés. Rien perdu.
Trois PNG (`utils/IMG_866{9,70,71}.PNG`) n'existaient que dans l'index corrompu (ni sur
disque, ni dans HEAD) → extraits par hash de blob avant le reset, mis de côté hors dépôt.

**À surveiller** :
- **Ça se reproduira** tant que le dépôt vit sous `~/Desktop` synchronisé iCloud. Vrai
  correctif : sortir les repos git du périmètre iCloud (ou exclure `.git/`).
- Réflexe : devant un `git status` qui annonce des suppressions massives non demandées,
  **ne jamais committer** — vérifier `ls .git/` (présence d'un `index 2`), la taille et
  la mtime de `.git/index`, puis `git reset` (jamais `--hard`, qui lui détruirait le
  worktree que l'index corrompu prétend supprimé).

---

## 2026-07-31 — Spinddle : le plateau bascule, les mots ne bougent pas

**Trigger** : envie d'un mode où la grille se réoriente en cours de partie. Première
piste explorée : une grille **torique** (sortir à gauche revient à droite). Abandonnée
après prototype — cf. « Piste écartée » plus bas.

**Le fait qui fonde le mode** : les 8 symétries du carré (4 rotations + 4 miroirs)
préservent l'adjacence roi. L'ensemble des mots trouvables est donc **rigoureusement
identique** dans les 8 orientations — vérifié sur les 4 grilles anniversaire × 8
transformations, 448/508/423/297 mots inchangés à chaque fois, avec 10 à 16 lettres
sur 16 qui changent de place. On retire au joueur ses repères, jamais ses possibilités.

**Options envisagées** :
- a) Base **chrono 2 min** (façon Ruddle) : la bascule coûte des secondes de jeu.
- b) Base **pyramide illimitée** (façon Pyramiddle).
- c) Nouveau `kind` dédié.

**Choix** : b), avec `kind: 'pyramid'` réutilisé tel quel.

**Pourquoi** : « illimité » n'est pas sans horloge — `elapsed_secs` départage déjà le
classement du jour, et **la plupart des joueurs complètent la pyramide** (confirmé par
Hatim). Le classement est donc de fait une course au temps : chaque bascule mal encaissée
se paie au rang, sans qu'on ait besoin d'un chrono. Le chrono aurait en plus fait doublon
avec Ruddle, déjà dans le cycle dominical. Enfin, un mode à base pyramide se contente
d'un `spin?: SpinConfig` sur `PyramidMode` — aucun nouveau moteur, aucun `if` par mode.

**Implémentation — le point à retenir** : le DOM ne bouge pas. Seule une transform CSS
oriente le plateau, avec une contre-transform (`T⁻¹ = S·R(−θ)`) sur le contenu des cases
pour que les lettres restent droites. `data-row`/`data-col`, l'adjacence, le tracé et la
validation ignorent totalement l'orientation — **et le serveur aussi** : il valide sur la
grille canonique et n'a jamais besoin de savoir ce que le joueur voit. C'est la propriété
qui rend le mode quasi gratuit et impossible à casser côté anti-triche.

**Bascule en plein tracé — le mot est conservé** : le prototype différait la bascule tant
que le doigt était posé ; arbitré dans l'autre sens à l'usage. Elle a lieu quoi qu'il
arrive, **sans perdre le mot en cours** : la sélection est mémorisée par identité de case,
pas par position à l'écran, donc elle survit gratuitement à la rotation — le joueur se
réoriente et finit son mot. Seule précaution : la saisie est verrouillée pendant les 550 ms
d'animation, sinon une case adjacente qui défile sous un doigt immobile s'ajoute toute
seule au mot.

**Tradeoffs assumés** :
- **15 s** et non 10 : une partie Pyramiddle dure 5 à 10 min, à 10 s ça ferait 30 à 60
  bascules — d'excitant à pénible.
- 550 ms d'input verrouillé à chaque bascule. Assumé : c'est le prix de l'absence de
  lettres parasites, et ça reste une fraction du temps de partie.
- Ce qui a été validé au prototype, c'est la **version chrono**. La sensation sans horloge
  sera plus posée. À réévaluer après le premier vrai dimanche.
- On ne sait pas encore si la désorientation gênera réellement : en Boggle on rescanne en
  permanence, on mémorise peu de positions. Le premier 23/08 le dira.

**Piste écartée — la grille torique** : mesurée avant de coder. Sur un tore chaque case a
8 voisins, le dico explose (×2,5 à ×4 : 448 → 1804 mots sur la grille Ay), ce qui obligeait
à monter la pyramide jusqu'à 10L. Surtout, tracer un mot au doigt imposait d'afficher un
halo de copies (rendu 6×6 pour une grille 4×4) **et** de rendre ce cadre déplaçable, les
copies se répétant tous les 4. Verdict après prototype jouable : trop gros à l'écran
(5×5 est le maximum tenable), et on perd la lisibilité — l'anneau ne se lit pas comme le
reste de la grille. Les mesures restent valables si le sujet revient.

**Identité visuelle — une couleur et un emblème par mode** : profité de l'ajout pour poser
la règle. Spinddle a d'abord été peint en violet `#a78bfa`, trop proche du violet BiGriddle
`#c084fc` — corrigé en rose `#fb7185`, seule famille libre parmi les 5 modes permanents.
Et `emblem: EmblemId` devient un champ **obligatoire** de `DailyModeBase` (rendu par
`ModeEmblem` à partir d'icônes lucide-react, déjà une dépendance) : un nouveau mode ne
compile pas sans le sien, plutôt qu'un champ optionnel qu'on oublie. L'emblème Spinddle
tourne en continu sur l'accueil — il annonce la règle avant même de lancer la partie.

**À surveiller** :
- Ambre Pyramiddle et orange Triddle restent voisins : à retravailler si un 7e mode arrive.
- `SUNDAY_CYCLE` passe à **5 semaines**. Spinddle ajouté **en fin de tableau** pour ne pas
  décaler les dimanches déjà calés (02/08 Ruddle, 09/08 Speedle, 16/08 BiGriddle) —
  vérifié client ET serveur. Tout futur mode dominical doit suivre la même règle.
- Le calque de contenu des cases **doit** garder `pointer-events-none`, sinon
  `elementFromPoint` tombe dessus et le tracé au doigt casse silencieusement.
- Sync `_shared/dailyModes.ts` + redéploiement de l'Edge Function, sans quoi le 23/08
  renverra `mode_mismatch` sur toutes les soumissions.

---

## 2026-07-30 — Anniversaire Ay : critère de furtivité dans le solveur de grille

**Trigger** : anniversaire d'Aymane le samedi 01/08 (29 ans). Demande explicite : le mot
perso `AYMADEIT` doit être **attendu mais pas évident**. Les 4 grilles anniversaire
précédentes optimisaient uniquement la richesse du dictionnaire — le mot thématique
tombait où il tombait, souvent en bloc compact dans un coin, repérable en une seconde.

**Options envisagées** :
- a) Choisir à la main parmi le top-5 du solveur existant — aucune des 5 n'était furtive,
  et pour cause (cf. le bug ci-dessous).
- b) **Ajouter un critère de furtivité opt-in au solveur générique** et trier dessus.
- c) Grille dessinée à la main — infaisable avec 3 mots imposés et une pyramide à couvrir.

**Choix** : b), via `STEALTH_WORD=<mot>` sur `scripts/optimize-birthday-taha.mjs`.
Grille retenue (448 mots dico + `aymadeit` bonus, pyramide 3→8 complète) :
```
M Y S P     ordre AYMADEIT :  3 2 . .
A S A T                       4 . 1 8
T D I R                       . 5 7 .
E L E S                       . . 6 .
```

**Bug de fond découvert au passage (le vrai apport de la session)** : `collectSolutions`
plafonnait à `MAX_SOLUTIONS = 200 000` placements, et le DFS place le premier mot en
partant de la case 0. Le plafond était atteint **avant** que la recherche n'ait quitté le
coin haut-gauche → 100 % des solutions candidates avaient le mot qui démarre en A1. Le
solveur n'explorait qu'un seizième de l'espace, en silence, depuis la grille Fate.
Corrigé par un **quota par case de départ** (`MAX_SOLUTIONS / 16`). Les grilles Fate,
Taha et Hatim ont donc été choisies dans un espace tronqué — sans conséquence (elles sont
figées en dur et jouées), mais l'explication du « toutes les propositions se ressemblent ».

**Comment se mesure la furtivité** : on énumère TOUS les chemins traçant le mot, on note
la visibilité de chacun et on garde **le pire cas** (le chemin le plus repérable est celui
qu'un joueur trouvera). Composantes : segments rectilignes, compacité de la bounding box,
respect du sens de lecture, amorce (les 3 premières lettres qui se lisent de gauche à
droite = le mot se donne tout seul), départ dans un coin. Bonus de discrétion pour les
lettres du mot présentes en surnombre (fausses pistes), pondéré par la **rareté réelle** en
français — volontairement découplé de `LETTER_WEIGHTS` qui pilote la probabilité de
tirage, sinon rendre le Y plus fréquent le dévaluerait mécaniquement comme leurre.

**Pourquoi cette grille** : le tracé part du **centre** (C2), monte à gauche, redescend en
diagonale jusqu'en bas puis remonte à droite — il traverse toute la grille. Et `M Y` se lit
de gauche à droite en première ligne alors que le M est la **3ᵉ** lettre : le joueur qui
accroche le Y (lettre rare, ancre visuelle naturelle) part du mauvais côté.

**Refacto au passage** : `BIRTHDAY_AGE` dans `dailyModes.ts` remplace deux chaînes de
ternaires par `mode.id` (HomeScreen + DailyResultsScreen) qui avaient déjà divergé —
l'overlay « Happy N » ne se déclenchait que sur 2 des 4 anniversaires. Ajouter un
anniversaire = 1 mode + 1 ligne.

**Tradeoffs assumés** :
- 448 mots contre 513 pour la meilleure grille non-furtive : dictionnaire un peu moins
  riche, dans la norme des grilles anniversaire précédentes (Taha 297, Hatim 423).
- Pas de Y leurre : en forcer un fait chuter le dico sous 400 mots (le Y ne produit
  presque rien en français). Arbitré en faveur de la qualité de jeu pour tout le monde.

**À surveiller** :
- Sync `_shared/dailyModes.ts` + `MODE_BONUS_WORDS` + **redéploiement de l'Edge Function
  AVANT le 01/08**, sinon toutes les soumissions du jour sont rejetées en silence.
- Le mode a été vérifié en exécutant le vrai code serveur : `modeForDate('2026-08-01')`,
  grille identique côté client/serveur, `aymadeit` accepté, pyramide complétable, 02/08
  toujours Ruddle.

---

## 2026-07-25 — Ruddle en rotation + fin de l'insert direct (tous modes via edge function)

**Trigger** : demande d'ajouter Ruddle au cycle dominical (premier passage 02/08). Or Ruddle utilisait encore l'insert direct client, chemin prouvé cassé par l'incident Speedle du 12/07.

**Options envisagées** :
- a) Recréer la policy RLS d'INSERT client (scopée aux modes non-pyramide) — rapide mais rouvre un vecteur de triche total sur ces modes
- b) **Passer Ruddle par l'edge function comme Speedle** — validation serveur complète, cohérence de l'archi

**Choix** : b). `SUNDAY_CYCLE` à 4 modes `[triddle, ruddle, speedle, bigriddle]`, `SUNDAY_REF` déplacée au 2026-07-26 (préserve Triddle le 26/07, place Ruddle le 02/08). `generateRuddleGrid` répliqué serveur (≡ `generateGrid` client, minWords=120), score = Σ `scoreForLen`, temps borné 120s. `DIRECT_INSERT_MODES` supprimé.

**Pourquoi** : l'insert direct était mort de toute façon (RLS), et la validation serveur Ruddle est triviale (mêmes primitives que Speedle).

**Tradeoffs assumés** : `modeForDate` sur les dimanches < 26/07 ne reflète plus l'historique réel (05/07 résout ruddle au lieu de triddle) — sans impact car rien ne résout de mode pour une date passée ; documenté dans le code.

**À surveiller** : tout nouveau mode daily DOIT avoir sa branche de validation dans `submit_daily/index.ts` + son generate dans `_shared/dailyModes.ts` AVANT son premier jour en rotation. Testé live : temps 900s borné à 120s, mots non traçables rejetés.

---

## 2026-07-12 — Incident leaderboard Speedle vide : RLS + validation serveur + reset

**Trigger** : premier dimanche Speedle, aucun résultat en base. L'insert direct client (`DIRECT_INSERT_MODES`) échouait silencieusement : la policy RLS d'INSERT sur `daily_results` n'existe pas en prod (supprimée à la mise en place de l'edge function anti-cheat). Chemin jamais exercé avant → invisible.

**Options envisagées** :
- a) Recréer la policy INSERT scopée `mode IN ('ruddle','speedle')` — fix 1 min mais scores non validés
- b) **Edge function avec validation Speedle** — mots revalidés, temps borné par `startSecs + Σ bonus` (anti-cheat réel sur le temps de survie), score composite recalculé serveur

**Choix** : b) + reset complet du défi (SEED_OVERRIDE `2026-07-12-v2`, DELETE des rows, tout le monde rejoue). Grille v2 pour ne pas avantager ceux qui avaient vu la grille du matin ; onglet Mots masqué par date (`HIDE_WORDS_DATES`) car les localStorage "déjà soumis" donnaient accès au spoiler.

**Corollaires** :
- Trigger `player_stats` patché : Speedle/Ruddle exclus de `fastest_complete_secs` (une survie de 5s écrasait le record vitesse ⚡), `best_daily_score` et `total_score` (composite ~70M). SQL de réparation rétroactive exécuté.
- Score composite jamais affiché brut : drawer affiche "Xs survie" (`isSpeedleEntry`).
- Race condition résultats : l'onglet Classement post-partie fetchait avant la fin de la validation serveur (plusieurs secondes) → hook `useDailyLeaderboard` avec retry tant que `is_me` absent (4×/2.5s), partagé par les 3 écrans de résultats.

**À surveiller** : les échecs d'insert silencieux (`console.error` seulement). Si un leaderboard reste vide un jour de nouveau mode, vérifier RLS en premier.

---

## 2026-07-05 — Rotation dimanche 3 modes + unification edge function

**Trigger** : ajout de Speedle au calendrier. On voulait un défi spécial le dimanche différent chaque semaine, sans casser Triddle/BiGriddle déjà en place. L'edge function était par ailleurs désynchronisée du client depuis le renaming Marathon→Triddle et l'ajout Ruddle/Speedle (client sait, server pas).

**Options envisagées** :
- a) Ajouter Speedle en one-shot via `SPECIAL_DATES['2026-07-12']` — simple mais rigide, il faudra le refaire pour la 3e occurrence
- b) **Rotation à 3 modes `[triddle, speedle, bigriddle]` via `sundayMode()`** — élégant, auto-alimenté, sync client/server
- c) 4 modes rotation en incluant Ruddle — mais Ruddle n'est pas "sunday material" (2min = trop court pour un défi hebdo spécial)

**Choix** : b) rotation 3 modes, unifiée client + server.

**Pourquoi** :
- Auto-alimente : ajoute juste une position dans `SUNDAY_CYCLE` pour un nouveau mode dimanche.
- Modulo positif `((x % n) + n) % n` protège contre les dates avant `SUNDAY_REF` (utile côté server pour valider des vieux résultats).
- Client et server calculent le MÊME `sundayMode()` : évite tout mismatch silencieux.

**Détails implémentation** :
- Client [`src/lib/dailyModes.ts`](../src/lib/dailyModes.ts) : `SUNDAY_CYCLE = [triddleMode, speedleMode, bigriddleMode]`.
- Server [`supabase/functions/submit_daily/_shared/dailyModes.ts`](../supabase/functions/submit_daily/_shared/dailyModes.ts) : `SUNDAY_CYCLE = [marathonMode, speedleMode, bigriddleMode]` (marathonMode car `id='marathon'` conservé pour compat DB).
- Server ajoute `RuddleMode`/`SpeedleMode` types (minimal, sans generate) + `isRuddleMode`/`isSpeedleMode` guards.
- Server `modeForDate` accepte tous les overrides du client : `triddle|marathon|bigriddle|classic|ruddle|eclair|speedle|infini`.
- Server `index.ts` renvoie `400 { error: 'submit_via_direct_insert' }` si un claim Ruddle/Speedle arrive quand même via l'edge function (défense en profondeur — normalement bloqué par `DIRECT_INSERT_MODES` côté client).

**Tradeoffs assumés** :
- Le server n'a pas de `generate()` pour Ruddle/Speedle → si un jour on veut de l'anti-cheat sur ces modes, il faudra porter le générateur générique + définir un canonique pour "max de mots trouvés" (assez trivial vs pyramide).
- La rotation est hardcodée dans le code. Modifier l'ordre = deploy client + server + Cloud Build. Acceptable vu la simplicité.

**À surveiller** :
- **Sync obligatoire** : toute modification de `SUNDAY_CYCLE` doit être répercutée sur client + server AVANT deploy. Sinon un joueur qui a du JS mis en cache d'AVANT le deploy générera une grille différente que celle du server → mode mismatch. La règle d'or "sync Edge Function" du CLAUDE.md tient.
- **Compat historique** : les résultats stockés en base avant 2026-07-05 avec `mode='marathon'` restent valides — le server accepte le claim `'marathon'` toujours, et le kind côté server est `'marathon'` (id inchangé).
- Ruddle/Speedle sur le server = types nus. Si un mainteneur veut ajouter un vrai check anti-cheat, il devra créer un vrai generate() + une logique canonique.

---

## 2026-07-04 — Modes Ruddle + Speedle + Pattern ModeAdapter

**Trigger** : ajout de 2 modes non-pyramidaux (Ruddle = 2min chrono max de mots, Speedle = sablier 45s survie). Impossible à faire proprement avec l'archi précédente où chaque mode ajoutait ~50 lignes dans App.tsx (états, callbacks, branches de rendu). App.tsx faisait déjà 810 lignes.

**Options envisagées** :
- a) Refacto minimal : extraire un `buildSubmitPayload(mode, result)` centralisé, garder tout le reste inline. Effort ~30 min. Résultat : App.tsx ~500 lignes, ~50 lignes/nouveau mode.
- b) **Pattern ModeAdapter complet** : 1 fichier `src/lib/modes/<mode>.tsx` par mode avec `init/GameScreen/ResultsScreen/buildSubmitPayload`. Dispatch par kind dans `registry.ts`. Effort ~2h. Résultat : App.tsx ~450 lignes, ~1 fichier/nouveau mode.

**Choix** : b) ModeAdapter complet.

**Pourquoi** :
- 4 modes existants (Pyramide/Marathon/Ruddle/Speedle) + roadmap qui parle de mode Thématique / Achievements / mode anniv 30 ans → 5+ modes probables sous 6 mois.
- Option a) devient un pansement au mode 5. La refaire 2 fois = plus cher que faire b) une fois.
- Long-term thinking : "evolvable choices over quick but rigid" (règle CLAUDE.md).

**Détails implémentation** :
- Interface `ModeAdapter<TState, TResult>` dans [`src/lib/modes/types.ts`](../src/lib/modes/types.ts).
- 4 adapters : `pyramid.tsx`, `triddle.tsx`, `ruddle.tsx`, `speedle.tsx`. Chacun expose `init(mode, date, trie): TState`, `GameScreen`, `ResultsScreen`, `buildSubmitPayload`.
- Registry [`src/lib/modes/registry.ts`](../src/lib/modes/registry.ts) : dispatch `switch (mode.kind)`.
- App.tsx passe de 810 → 451 lignes. State opaque (`modeState`, `modeResult` typés `unknown`), rendu délégué à `adapter.GameScreen` / `adapter.ResultsScreen`.
- PyramidGameScreen extrait de App.tsx (215 lignes) — encapsule countdown/session persist/handleWordSubmit/useTimeReminder.
- Hook réutilisable `useCountdown` + composant `CountdownScreen` (fullscreen 3-2-1-Go) partagés par tous les modes.
- Composants partagés `results/LeaderboardTab.tsx` + `results/WordsListTab.tsx` + `leaderboard/WordCountStrip.tsx`.

**Renaming** : Marathon → Triddle partout dans le code (types, fichiers, adapters) MAIS `mode.id='marathon'` conservé pour compat DB (résultats existants du test 2026-05-17). Le server accepte toujours claim `'marathon'`. Détail commenté dans dailyModes.ts.

**Anti-cheat asymétrique** :
- Modes pyramide (Pyramiddle/BiGriddle/Triddle) : anti-cheat serveur via Edge Function comme avant.
- Modes non-pyramide (Ruddle/Speedle) : insert direct client dans `daily_results`, RLS `auth.uid = user_id`. Assumé v1 car pas de canonique pyramidal.

**Scoring** :
- Ruddle : `scoreForWord` standard cumulé, `elapsed_secs=120` constant.
- Speedle : score composite 3 tiers `survivedSecs*1M + wordCount*100 + maxWordLen`. Ordre : survie > nb mots > mot le plus long. Bonus temps par mot en courbe convexe `3=1..8+=15` (dans `speedleScoring.ts` partagé).
- Leaderboard filtré par `mode.id` (fetchDailyLeaderboard signature étendue).

**Tradeoffs assumés** :
- Insert direct client Ruddle/Speedle = pas d'anti-cheat serveur. Acceptable en v1, à durcir si le jeu prend.
- ~50 lignes de shell dupliquées dans RuddleResultsScreen / SpeedleResultsScreen / TriddleResultsScreen. Un `DailyResultsShell` factorisable si on ajoute un 4e mode non-pyramide.

**À surveiller** :
- Ajout d'un nouveau mode = 3 fichiers minimum : `src/lib/modes/<mode>.tsx` + `<Mode>GameScreen.tsx` + `<Mode>ResultsScreen.tsx` + entrée dans registry. Bien documenter le pattern dans CLAUDE.md.
- Sync client/server côté dailyModes.ts pour les kinds — si on ajoute un mode qui doit passer par l'edge function, ne pas oublier de le porter côté server ET de gérer son kind dans index.ts.

---

## 2026-07-01 — Cap 5 mots ≥8L sur mode Classique

**Trigger** : les grilles classiques devenaient trop faciles — trop de longs mots disponibles rendaient le plafond de la pyramide (8L) trivialement remplissable. Perte de challenge stratégique pour les joueurs habitués.

**Options envisagées** :
- a) Baisser le plafond de la pyramide (3→7 au lieu de 3→8)
- b) **Rejeter les grilles avec >5 mots ≥8L** au générateur
- c) Augmenter `minWordsAtCap` (force plus de mots mais compte pas la richesse totale)

**Choix** : b) `maxWordsAtCap: 5` sur `classicMode`.

**Pourquoi** :
- Préserve la pyramide 3→8 (identité du jeu inchangée).
- Rareté des long mots = récompense la recherche stratégique.
- Test empirique : 6 dates futures trouvent une grille valide en 1-4 essais → aucune contrainte perf.

**Tradeoffs assumés** :
- Le générateur peut occasionnellement fallback sur la meilleure grille non-conforme (score-based) si aucune ne passe le cap. Rare mais possible.
- Ne s'applique QU'À classique : BiGriddle garde ses grilles riches (défi dominical).

**À surveiller** :
- Les 2 copies du générateur doivent rester sync (`src/lib/dailyModes.ts` + `supabase/functions/submit_daily/_shared/dailyModes.ts`). Si un joueur a un JS mis en cache d'AVANT le deploy, il générera une grille différente que celle du serveur → soumission rejetée en silence.
- Si extension à Triddle/BiGriddle : réévaluer le seuil (leurs caps sont 7 et 10 respectivement, "≥cap" a un autre sens).

---

## 2026-06-30 — Olympic ranking (ex-aequo acceptés) sur classement jour + agrégats

**Trigger** : les joueurs voulaient que 2 ex-aequo parfaits (même score ET même temps) affichent le même rang. Avant : `created_at` cassait toujours l'égalité de manière invisible.

**Choix** :
- **Classement Jour** : Olympic ranking calculé en JS (forward pass sur les résultats déjà triés par score/elapsed_secs/created_at). Same rank si (score, elapsed_secs) identiques. `created_at` reste tiebreaker d'ordre d'affichage seulement.
- **Classement Semaine/Mois** : `rank()` Postgres avec tiebreakers `points DESC, top1 DESC, top2 DESC, total_played ASC` (jouer moins pour même résultat = mieux classé). Égalité parfaite = même rang → bonus hebdo partagé (2 top1 ex-aequo → +5 chacun, suivant à rang 3 = +1).

**Pourquoi** :
- Effet Olympic (1, 1, 3, 4...) plus juste que 1, 2 sur base created_at.
- Le rank Postgres fait naturellement du "skip" après tie.
- Le forward pass JS est plus simple qu'une RPC pour 20 lignes / jour.

**À surveiller** :
- `key={entry.user_id}` obligatoire dans les .map() React (pas `entry.rank` qui peut être dupliqué).
- La colonne `rank` du RPC `top_aggregated_players` est calculée côté SQL — le front l'affiche directement (pas de `i+1`).

---

## 2026-06-30 — Mode anniversaire Fate + script d'optimisation de grille

**Trigger** : 59 ans de Fate. Envie d'un mode spécial dans l'esprit de `birthday-2026-04-30` (60 ans) mais qui embarque plusieurs mots thématiques (MAMAN, AMOUR, BISOU) dans la grille.

**Options envisagées** :
- a) Grille aléatoire seedée + insertion forcée d'un mot (comme birthday 60)
- b) **Grille 100% fixe** optimisée par script offline avec DFS + trie
- c) Générateur avec contraintes multiples (path finding runtime)

**Choix** : b). Grille déterministe hardcodée dans le mode :
```
A M O U
M S S R
A E I A
N T B P
```

**Pourquoi** :
- 3 mots forcés (MAMAN + AMOUR + BISOU) = trop de contraintes pour un générateur runtime (retry cost).
- Script offline (`scripts/optimize-birthday-fate.mjs`) teste 30k combinaisons des 5 cases libres, garde la meilleure au sens weighted-score par longueur.
- Résultat : 508 mots dont 34 mots de 8L, 12 de 9L, 4 de 10L. Pyramide 3→8 confortable.

**Tradeoffs assumés** :
- Grille identique pour tout le monde (pas de "seed personnel" — mais c'est le cas pour tous les daily, c'est l'esprit).
- Le pattern "script offline pour thématique" ne scale pas si on veut 1 grille thématique par semaine.

**À surveiller** :
- Le script `optimize-birthday-fate.mjs` peut être réutilisé pour d'autres thèmes. Modifier `FIXED` et `FREE_CELLS`, re-run.
- Sync obligatoire vers `_shared/dailyModes.ts` + redéploiement Edge Function AVANT la date d'activation, sinon soumissions rejetées.

---

## 2026-06-29 — Profil joueur cliquable + badges 🏆 mois remportés

**Trigger** : les joueurs voulaient voir les stats des autres pour la compétition et la comparaison. Besoin aussi d'un signe de "vieux briscard" (mois gagnés).

**Options envisagées** :
- a) Nouvelle modale au-dessus du drawer classement
- b) **Navigation interne au drawer** (clic → vue profil, bouton retour)
- c) Onglet Stats dédié dans le drawer

**Choix** : b). Le clic sur une ligne remplace le contenu du drawer par la vue profil.

**Pourquoi** :
- Pas de superposition de drawers (moche visuellement, z-index hell).
- Pattern mobile-native compréhensible.
- Onglet dédié = trop lourd pour cette itération.

**Backend** :
- Nouvelle RPC `player_profile_stats(user_id uuid)` retournant top1/2/3 all-time, week_wins, month_wins, longest_word, fastest_complete_secs.
- Ajout de `month_wins` colonne à `top_aggregated_players` pour afficher les badges.
- Coût de calcul acceptable à notre échelle (~1500 daily_results). À reconsidérer > 10k joueurs → materialized view.

**Affordance visuelle** :
- Chevron `›` à droite de chaque ligne (Jour + Classement).
- Badges 🏆 × month_wins collés au pseudo dans le Classement (max 3 + "+N" si plus).

---

## 2026-06-28 — Timezone Europe/Paris pour les bornes semaine/mois SQL

**Trigger** : lundi 29/06 à 00:30 heure de Paris, le classement Semaine affichait encore la semaine précédente. Cause : `current_date` en Postgres = date UTC. À 00:30 CEST (UTC+2), UTC est encore la veille.

**Choix** : remplacer partout `current_date` → `(now() at time zone 'Europe/Paris')::date` dans les RPC.

**Pourquoi** : les joueurs sont majoritairement à Paris (CEST). La date du jour côté client est déjà locale (`getDate()` sur `Date`). Aligner le SQL sur Paris = cohérent.

**À surveiller** :
- Si le jeu passe international, cette timezone hardcodée poserait problème. Solution future : timezone par utilisateur, mais overkill pour l'instant.
- Sync côté client : `todayString()` dans `src/lib/url.ts` utilise `getDate()` local → dépend du navigateur du joueur. Si joueur en UTC−5, sa "date d'aujourd'hui" ≠ Paris. Cas rare.

---

## 2026-06-27 — Fusion des comptes doublons via SQL manuel

**Trigger** : plusieurs joueurs avaient plusieurs comptes (auth anonyme + changement de pseudo + changement de device). Ex : Ay/Aymane, Kmano/Khouzema, Arva×2, DreamTim×3, HatimIL×2, Rafik×2, Kis×5.

**Choix** : fonction SQL `merge_user(from_id, to_id)` qui :
1. Gère les collisions `daily_results` (unique sur `user_id, date`) → garde le meilleur des deux résultats.
2. Réattribue `game_results` (pas de contrainte).
3. Recompute `player_stats` de zéro depuis `daily_results + game_results` (les triggers ne réagissent qu'à INSERT, pas UPDATE → sinon stats désynchronisées).
4. Supprime le profil source.

**Pourquoi le recompute plutôt que INSERT+ON CONFLICT** :
- Les triggers `update_stats_on_daily` / `update_stats_on_game` ne firent que sur INSERT.
- ON CONFLICT ne mergerait que 5 colonnes sur 17 → stats partielles.
- Fonction `recompute_player_stats(uid)` réagrège proprement depuis `daily_results`/`game_results`.

**À surveiller** :
- Nouveaux comptes doublons à surveiller mensuellement. Solution long terme = auth email (dans backlog).
- Si nouvelle colonne dans `player_stats`, penser à mettre à jour `recompute_player_stats`.

---

## 2026-06-28 — Classement Semaine/Mois + bonus hebdo (remplace cumul/mensuel)

**Trigger** : le classement all-time était biaisé envers les anciens joueurs (impossible de rattraper le top après 2-3 semaines de retard) → frustration des nouveaux. Besoin d'une compétition qui se renouvelle.

**Options envisagées** :
- a) Garder mensuel seul, virer all-time
- b) **Semaine + Mois avec bonus hebdo +5/+3/+1 injecté dans le mois**
- c) Semaine + Mois + Année (3 onglets)

**Choix** : b)

**Pourquoi** :
- La semaine donne une compétition à court terme renouvelable, le mois récompense la régularité.
- Le bonus hebdo crée un "trophée" hebdomadaire qui persiste dans le mois → la semaine "compte" sur la durée.
- Le all-time n'est pas regretté : `total_score`, `longest_word`, `best_daily_streak` dans la section "Vous" valorisent déjà l'historique long terme.

**Implémentation** :
- Semaine = lundi-dimanche (ISO, `date_trunc('week', date)`).
- Bonus calculé **à la clôture** : top1/2/3 d'une semaine ne sont crédités que quand la semaine est terminée (`week_start + 7 days <= current_date`). La semaine en cours = compétition pure, sans bonus visible. Au passage du lundi suivant, +5/+3/+1 sont figés.
- Bonus appartient au mois contenant le **lundi** de la semaine (cas simple : la quasi-totalité des semaines sont dans un seul mois ; le cas chevauchant tombe sur le mois du lundi).
- Tout calculé à la volée dans la RPC `top_aggregated_players(period, lim)` — aucun job cron, aucune table extra.
- RPC `my_aggregate_stats(my_id, period)` retourne aussi `weekly_bonus` pour l'afficher dans la section "Vous".

**Tradeoffs assumés** :
- Le calcul à la volée est O(n daily_results × log n) — OK tant qu'on est sous le million de résultats. Si on scale beaucoup, materialized view envisageable.
- Le bonus à la clôture = pas de "live" thrill pendant la semaine. Choix assumé : moins frustrant si on perd sa 1ʳᵉ place dimanche soir.
- API breaking : `fetchAggregateLeaderboard(yearMonth)` → `fetchAggregateLeaderboard(period)`. Cache local du drawer reset (state ré-init au reload).

**À surveiller** :
- Si la définition de la semaine doit changer (calendaire vs ISO), `date_trunc('week')` à remplacer.
- Une semaine qui chevauche mai/juin : son bonus tombe sur le mois du lundi. À ré-évaluer si confusion utilisateur.
- Le `period` parameter de la RPC est sans validation Postgres → si on en ajoute un nouveau (`year`), bien étendre les branches `case when`.

---

## 2026-06-25 — Classement cumul/mensuel + record du mode sur l'accueil

**Trigger** : besoin d'un vrai leaderboard pour engager les joueurs (au-delà du classement du jour). Le user voulait aussi un "record du défi" affiché sur l'accueil pour donner un challenge psychologique (battre HatimIL).

**Options envisagées** (stockage classement cumul) :
- a) **RPC PostgreSQL** (`function top_aggregated_players`) — agrégation à la demande, zero maintenance
- b) Materialized view + refresh planifié — plus rapide en lecture mais stale + complexité
- c) Table dédiée + triggers — rapidissime mais triggers complexes, rebuild si delete (cas déjà vécu)
- d) Calcul côté client — ne scale pas, sale

**Choix** : a) RPC PostgreSQL.

**Pourquoi** :
- Volume actuel : <10k lignes daily_results. Rank() over partition + group by reste <100ms.
- Zero maintenance : pas de refresh à planifier, pas de triggers à débugger sur delete.
- Test de scalabilité : à 1M lignes, encore acceptable (~1s, qui peut être amélioré via index si besoin).
- Si jamais on atteint vraiment des limites de perf, on pourra passer à b) ou c) sans changer le contrat de l'API client.

**Tradeoffs** :
- 1 RPC à maintenir dans le SQL (déployé manuellement via SQL Editor — MCP read-only)
- Filtre temporel par préfixe `date like 'YYYY-MM-%'` : pas optimal pour très gros volumes, mais simple. Index sur `date` à ajouter si besoin futur.

**Système de points** : 3pts top1, 2pts top2, 1pt top3 par (date, mode). `rank()` avec tiebreaker `created_at` → premier qui finit gagne, jamais d'ex-aequo silencieux.

**Filtrage mode** : tous modes confondus (Classic + BiGriddle + Triddle agrégés). Justification : sinon les classements deviennent trop fragmentés et les nouveaux modes (peu de tirages) ne génèrent pas de points significatifs.

**UI** : 2 onglets seulement (Jour + Classement), onglet Séries supprimé (peu utilisé). Sous-toggle Cumul / Ce mois sur Classement. Format compact : `1. HatimIL  8pts  2/1/0  23j`.

**Record sur l'accueil** : `fetchModeRecord(mode.id)` = `SELECT` direct avec ORDER BY elapsed_secs ASC LIMIT 1 sur les défis complétés du mode. Mis à jour à chaque rendu de HomeScreen (todayMode.id change quand on bascule de jour).

**À surveiller** :
- Si nombre de joueurs explose (>1k), monitorer latence du RPC. Plan B : index sur `daily_results(date, mode, score DESC)`.
- Le tiebreaker `created_at` repose sur le moment de l'INSERT côté Edge Function. Si le réseau du joueur lague et qu'il submit 30s après avoir vraiment fini, il perd l'égalité. Acceptable.

**À ne pas oublier** : appliquer `supabase_migration_leaderboard.sql` dans le SQL Editor avant que l'onglet Classement marche en prod. Sans la fonction RPC, l'appel échoue silencieusement et affiche "Aucun classement encore".

---

## 2026-05-21 — Whitelist conjugaisons verbales dans le dico

**Trigger** : trous récurrents (notait, citait, soulantes, etc.). Cause racine systémique : filtre par fréquence-lemme trop strict sur les formes ≥8L. ~1 plainte tous les 1-2 jours, bloquant avant industrialisation.

**Options envisagées** :
- a) Abaisser le seuil 8-10L de 1.0 à 0.5 — fix partiel, ~5-10% du gap résolu
- b) **Whitelist conjugaisons verbales** — toute forme de lemme VER acceptée
- c) Changer de source (Wiktionnaire brut, Reverso) — refacto majeur

**Choix** : b)

**Pourquoi** : résout 80%+ des cas (les verbes sont la majorité des plaintes). Reste léger (~30 lignes ajoutées dans `scripts/build-dict.mjs`). Risque de faux positifs limité car cgram=VER est curé par Lexique383.

**Implémentation** :
- Set `verbLemmes` : lemmes normalisés où cgram=VER (= infinitifs)
- Set `verbalOrthos` : orthos normalisés observés avec cgram=VER (= participes/conjugaisons)
- Passe 2 (Lexique) : bypass si forme=VER, OU si forme=ADJ/NOM mais lemme ∈ verbalOrthos (= adjectif verbal)
- Passe GLAFF : bypass si lemme ∈ (verbLemmes ∪ verbalOrthos)
- Filtre rétroactif : protège les `verbForms` du purge fréquence

**Résultat** : dico 87k → 153k mots (+76%). Tous les cas du backlog résolus sauf "soulantes" (absent des sources Lexique+GLAFF, pas un problème de filtre).

**Tradeoffs** :
- Dico passe de ~600 KB à ~1.3 MB (gzipped ~250 KB → ~400 KB). Bundle dico +66%, négligeable au regard du gain.
- Edge Function : **redeploy obligatoire** après chaque rebuild du dico (sinon les isolates Deno chauds gardent l'ancien dico en mémoire et rejettent les nouveaux mots).

**À surveiller** :
- Faux positifs verbes archaïques/régionaux qui pollueraient — surveiller plaintes joueurs ("ce mot existe pas !")
- Si la sample manuelle révèle des trucs zarbis : ajouter un seuil-lemme minimum (ex: ≥ 0.1) sur le bypass pour filtrer les verbes hyperrares

**Procédure de déploiement obligatoire** : `node scripts/build-dict.mjs` → vérif manuelle sample → `git push` + `vercel --prod --yes` (front) + `supabase functions deploy submit_daily` (edge). Skipper le dernier step = désynchro silencieuse.

---

## 2026-05-17 — Extraction ProgressStrip par mode (OCP)

**Trigger** : le rendu du strip de progression dans le classement venait d'être patché avec un `if (isMarathonMode) ... else ...` dans `LeaderboardDrawer.tsx`. Anticipation : à 3-5 modes, le dispatcher devient laid et chaque modif d'un mode oblige à toucher ce gros fichier.

**Options envisagées** :
- a) **Composant par mode dans un dossier dédié** + dispatch léger dans `ProgressStrip.tsx`
- b) Convention "metric agnostique" (extraire `completionPercent`, `topLevelReached` du mode et un seul renderer générique) → plus pauvre visuellement, impossible de faire des spécificités par mode
- c) Mode embarque sa fonction de rendu (`mode.renderLeaderboard()`) → couple game logic et React, et casserait la copie Deno de l'Edge Function

**Choix** : a)

**Pourquoi** :
- a) suit OCP : ajouter un mode = créer 1 fichier `XxxStrip.tsx` + ajouter un case dans `ProgressStrip.tsx`. Aucun autre fichier ne change.
- c) écarté car il ferait fuiter React dans `dailyModes.ts` (le module qui doit rester pur pour la copie Deno côté Edge Function)
- b) écarté car le user vient de demander un rendu différent pour Triddle → on veut explicitement de la liberté visuelle par mode

**Structure** :
```
src/components/leaderboard/
├── ProgressStrip.tsx   — dispatcher (branche sur mode.kind)
├── PyramidStrip.tsx    — pour PyramidMode (1 dot/créneau, doré au cap)
└── MarathonStrip.tsx   — pour MarathonMode (1 dot/grille, doré si complète)
```

**Tradeoffs assumés** :
- 3 fichiers pour ~70 lignes au lieu d'un `if/else` inline. Acceptable, c'est la lisibilité long-terme.
- Le dispatcher est toujours un `if/else if`. Pas grave : c'est UN endroit, court, explicite.

**À surveiller** : si un jour on veut afficher le `ProgressStrip` dans d'autres contextes (ex: `MarathonResultsScreen` → tab Classement), les composants sont déjà importables tels quels. Le dispatcher fait le bon choix automatiquement.

---

## 2026-05-16 — Triddle : `minWordsAtCap=5` (garantir 5 mots de 7L+ par grille)

**Trigger** : test du Triddle sur le dimanche 17/05 (override programmé). Au feedback initial, le mode était jugé "trop dur" — avec un seul mot 7L+ possible par grille, le joueur peut être coincé sur le top de la pyramide sans alternative.

**Options envisagées** :
- a) **Bump `minWordsAtCap: 5`** → garantit au moins 5 mots de 7L+ par grille
- b) Élargir la pyramide ou modifier le cap → change la mécanique de scoring
- c) Refacto plus profond (générer la grille à partir d'un pool prédéfini de mots) → trop d'effort pour un tuning

**Choix** : a)

**Pourquoi** : c'est exactement le paramètre prévu (déjà utilisé pour classic = 2 et bigriddle = 3). Test de faisabilité via `scripts/test-grid-size.mjs` :
- 5×7L+ sur 4×4 → 34% de grilles passent, médian 3 essais, p90 = 6 (budget MAX_ATTEMPTS_DAILY = 800)
- Pour 3 grilles (sub-seeds indépendants) : ~18 essais p90 total, OK

**Tradeoffs assumés** :
- Génération un peu plus lente (~30 ms au lieu de ~10 ms par grille) — imperceptible
- Si on monte plus haut (7×7L+, 24% de grilles), p90 = 7 essais, encore OK. À garder en tête si futur réglage
- **Important** : ce changement modifie la grille générée pour la date 2026-05-17 vs ce qui aurait été généré avant ce commit. Si quelqu'un a déjà testé l'URL avant le deploy, il verra une nouvelle grille au prochain refresh. Pas critique car personne n'avait soumis (la date est demain).

**À surveiller** :
- Feedback joueurs dimanche : 5×7L+ rend-il le mode plus accessible sans trop le simplifier ?
- Si trop facile → on baisse à 3. Si trop dur encore → on monte à 7.

---

## 2026-05-16 — Premier Triddle programmé (override SPECIAL_DATES)

**Trigger** : besoin de tester le mode Marathon en condition réelle (jusqu'ici uniquement accessible via URL override `?mode=marathon`). Choix : renommer en "Triddle" (= Tri + Griddle, plus parlant que "Marathon") et le pousser sur le défi du dimanche 17/05/2026.

**Options envisagées** :
- a) **Override ponctuel SPECIAL_DATES** (1 date précise) — minimal, observe l'effet sans engagement
- b) Alterner dimanches pair/impair dans le dispatcher (BiGriddle/Triddle)
- c) Remplacer définitivement BiGriddle par Triddle le dimanche

**Choix** : a)

**Pourquoi** : premier passage en prod = test. On veut voir si les joueurs s'engagent dans 3 grilles enchaînées avec timer, sans casser leur habitude BiGriddle dominicale. Si engagement OK → b). Si rejet → on n'a sacrifié qu'un dimanche.

**Tradeoffs assumés** :
- `name` changé sur tous les écrans (intro, carte, header) — mais `id: 'marathon'` conservé en DB pour ne pas casser le typage et faciliter le rollback / migration future
- Sync requis entre `src/lib/dailyModes.ts` (front) et `supabase/functions/submit_daily/_shared/dailyModes.ts` (edge) sur l'override SPECIAL_DATES. Fait. Si on oublie, l'edge function rejetterait les submits comme `mode_mismatch`.

**À surveiller** :
- Engagement vs un dimanche BiGriddle classique (taux de complétion, temps moyen, abandons à grille 2 ou 3)
- Si on étend à b), virer cet override ponctuel (sinon il prend précédence sur la règle d'alternance)

---

## 2026-05-08 — Anti-cheat via Edge Function Supabase

**Trigger** : le score était calculé côté client et envoyé brut à Supabase. Avec les DevTools, n'importe qui pouvait soumettre `score: 9999` et la DB l'acceptait — la RLS validait juste que `auth.uid() = user_id`, pas la cohérence du score.

**Options envisagées** :
- a) Trigger SQL (PL/pgSQL) qui valide la grille et le score → SQL pour faire un DFS sur une grille c'est l'enfer, dépendance forte au format de stockage
- b) Backend Node custom (Express + Fly.io) → serveur à maintenir, coût fixe ~5$/mois, latence vers Supabase
- c) Vercel Functions → même langage que le front (réutilisation de code), latence vers Supabase EU correcte mais pas optimale
- d) **Supabase Edge Function (Deno)** → intégrée à la DB (latence <10ms), JWT auto-validé, free tier généreux, scale à zéro

**Choix** : d) Edge Function Supabase

**Pourquoi** :
- Co-localisée avec la DB → latences DB <10ms vs ~100ms depuis Vercel ou un autre cloud
- L'auth est déjà câblée : la fonction reçoit le JWT du user et peut faire `getUser()` sans config manuelle
- Pas d'infra à gérer, pas de coût fixe

**Tradeoffs assumés** :
- **Code dupliqué** entre `src/lib/` (Node/browser) et `supabase/functions/submit_daily/_shared/` (Deno). On accepte la duplication parce qu'unifier les deux runtimes est plus de travail que de tenir à jour ~300 lignes en doublon. Mitigation : `CLAUDE.md` impose de synchroniser avant deploy.
- **Cold start** ~200-500ms sur la première invocation après inactivité. Acceptable pour une soumission (pas un endpoint chaud).
- **Format Deno** : pas de `node_modules`, imports via URL ou `npm:` prefix. Légère friction.

**À surveiller** :
- Si `gridGenerator.ts`, `dailyModes.ts`, `scoring.ts` ou `prng.ts` changent côté front, **redeployer la function** sinon le serveur valide une grille différente que celle du joueur
- Le dico est fetché depuis `https://ruzzle-custom.vercel.app/words_fr.txt` au cold start. Si le domaine change, mettre à jour `DICT_URL` env var dans Supabase

**Implémentation** : `supabase/functions/submit_daily/`

---

## 2026-05-08 — Drop policy RLS `daily_results_insert`

**Trigger** : suite à la mise en place de l'Edge Function, le path d'insert direct via REST devait être fermé pour fermer le contournement.

**Options envisagées** :
- a) Garder la policy → l'Edge Function et l'insert direct cohabitent, mais l'insert direct reste cheatable
- b) **Drop la policy d'INSERT** → seul le service role peut insérer (qui bypass RLS, utilisé par l'Edge Function)
- c) Remplacer la policy par une policy `WITH CHECK (false)` qui bloque tout insert authentifié → équivalent à b) mais explicite

**Choix** : b) Drop la policy

**Pourquoi** : pas de policy = aucun INSERT autorisé pour les rôles `anon` et `authenticated`. C'est le comportement par défaut de RLS. Plus simple à comprendre que c).

**Tradeoffs** :
- **Tout client tournant l'ancien code** (avant le deploy de la nouvelle version) verra ses submits direct échouer. À ce stade du projet (~5 utilisateurs), risque acceptable.
- Si on veut rollback (Edge Function down), il faut re-créer la policy. SQL à garder sous le coude :
  ```sql
  create policy "daily_results_insert" on daily_results
    for insert with check (auth.uid() = user_id);
  ```

**À surveiller** : la policy de SELECT `daily_results_select` reste en place — n'importe qui peut lire le classement, c'est voulu.

---

## 2026-05-08 — Règle de scoring : "plus long créneau vide ≤ longueur du mot"

**Trigger** : le user a remarqué un cas non géré. En mode classic, si le 8L+ est déjà rempli et que le joueur trouve un 9L, l'ancienne règle (`Math.min(9, 8) = 8`) trouvait le slot 8 déjà rempli et donnait 0 pt. Frustrant : un joueur trouve un mot long et n'a rien.

**Options envisagées** :
- a) Statu quo (0 pt si le slot calculé est rempli)
- b) Donner les points du mot dans le dernier slot disponible (peu importe la longueur du slot) → un 9L vaudrait 12 pts dans le slot 6L par exemple
- c) **Donner les points du SLOT (pas du mot) dans le plus long créneau vide ≤ longueur du mot** → un 9L peut remplir le 6L pour les 4 pts du créneau 6L

**Choix** : c)

**Pourquoi** : c) est cohérent avec le "rang" pyramidal. Le slot a un score fixe ; ce qu'on remplit dedans, c'est secondaire. Évite aussi le bug en marathon (cap 7L) où un 8L+ devrait valoir 7 pts max.

**Tradeoffs** :
- Léger comportement contre-intuitif : un 9L peut valoir moins qu'un 7L si le 7L est déjà rempli (le 9L file dans un slot plus court). Mais c'est cohérent : on ne récompense pas la "trouvaille longue" deux fois.
- Implémentation : nouvelle fonction `pyramidSlotForWord(rules, word, pyramidFound)` dans `dailyModes.ts`. Remplace `pyramidLevelKey`.

**À surveiller** : si on ajoute des modes avec d'autres règles de pyramide (ex: bonus de longueur), bien revisiter cette logique.

---

## 2026-05-08 — Marathon : type discriminé `DailyMode = PyramidMode | MarathonMode`

**Trigger** : ajouter le mode marathon (3 grilles enchaînées, timer 5 min) sans casser les modes pyramide existants.

**Options envisagées** :
- a) Étendre l'interface `DailyModeRules` actuelle pour gérer 1 ou plusieurs grilles via des champs optionnels → l'interface devient un fourre-tout, le code branche partout
- b) Faire une interface avec `grids: Grid[]` toujours (longueur 1 pour pyramide) → moins propre côté typing pour les modes pyramides simples
- c) **Tagged union TypeScript** : `kind: 'pyramid' | 'marathon'` + interfaces séparées + type guards → code clair, OCP respecté

**Choix** : c) Tagged union

**Pourquoi** : pyramide et marathon ont des shapes vraiment différentes (1 grille vs N, timer optionnel vs obligatoire, scoring nested vs flat). Forcer un même type créerait du couplage. Le tagged union laisse chaque mode être lui-même tout en permettant un dispatch propre.

**Tradeoffs** :
- Quand on ajoute un mode (Marathon-style ou autre), il faut mettre à jour les helpers (`isPyramidMode`, `isMarathonMode`, branches dans App.tsx)
- Les helpers `isPyramidComplete`, `pyramidLevelsFound`, `pyramidRows`, `levelLabel` ont été rendus structurellement compatibles (`PyramidLike = { pyramidLengths }`) pour éviter de spéculer si on ajoute un 3e type

**À surveiller** : si on ajoute un mode totalement différent (ex: défi sans pyramide, "un mot par jour" type Wordle), prévoir un nouveau `kind` et adapter le dispatcher.

---

## 2026-05-08 — Anti-refresh marathon... non, juste pyramide

**Trigger** : un joueur peut refresh la page pendant un défi quotidien et tout reset (chrono, mots trouvés). Trichable.

**Options envisagées** :
- a) Ne rien faire → trichable (statu quo)
- b) Persister tout l'état dans localStorage à chaque mot, restaurer au boot → bouchon contre le refresh innocent. Pas anti-cheat profond (dev tools peuvent toujours wipe localStorage).
- c) Tracker la session côté serveur (DB row "in_progress") → vraie protection mais coût d'archi

**Choix** : b) pour pyramide. Marathon non couvert pour le MVP.

**Pourquoi** : b) coûte ~50 lignes et stoppe 99% des cas de triche par refresh. Le c) demanderait une vraie session backend, lourd pour MVP.

**Tradeoffs** :
- Quelqu'un de motivé peut clear localStorage manuellement. À ce moment-là, l'unique constraint `(user_id, date)` côté DB l'arrête s'il a déjà soumis. Sinon ça passe.
- Marathon non couvert pour gagner du temps — à faire si Marathon devient un mode régulier.

**À surveiller** : si on ajoute du marathon récurrent dans le dispatcher, il faudra étendre la session pour gérer multi-grille.

**Implémentation** : `src/lib/dailySession.ts` + branchements dans `App.tsx` (bootstrap restore + per-word save).

---

## 2026-05-04 — BiGriddle (mode 5×5 dimanche)

**Trigger** : besoin de varier le défi du jour. Ruzzle classique 4×4 = lassitude potentielle pour les joueurs réguliers. Idée user : 5×5 le dimanche, plus dur.

**Options envisagées** :
- a) Garder un seul mode et augmenter la difficulté autrement (timer, mots requis...)
- b) **Grille plus grande le dimanche** (5×5, pyramide étendue 3→10)
- c) Grille 6×6 → écran trop large sur mobile

**Choix** : b)

**Pourquoi** : 5×5 reste lisible sur mobile (393px de large vs 470px pour 6×6, le second ne tient plus sur petit écran). Pyramide étendue à 10L donne de la profondeur sans être impossible (validé par script `scripts/test-grid-size.mjs`).

**Tradeoffs** :
- Le code de génération de grille devient paramétré sur la taille (anciennement hardcodé 4×4). Refacto modeste mais nécessaire.
- La carte mini-pyramide à l'accueil doit s'adapter (8 niveaux au lieu de 6).

**À surveiller** : `MAX_ATTEMPTS_DAILY` à monitorer. Sur 5×5 + pyramide 3→10 + ≥3 mots de 10L (comme on a configuré), p90 = 90 essais. Marge OK avec 800 d'attempts max.

**Implémentation** : `bigriddleMode` dans `dailyModes.ts`, dispatch via `modeForDate` (dimanche → bigriddle).

---

## ~2026-04-15 — Auth anonyme par défaut

**Trigger** : déployer Ruzzle vite sans tunnel d'inscription. Veut tester la rétention sans friction.

**Options envisagées** :
- a) Email + password → friction d'inscription, formulaire à coder, "mot de passe oublié" à gérer
- b) Magic link → meilleur UX qu'email+pw, mais round-trip mail à chaque login
- c) **Anonymous auth Supabase** → zéro friction, JWT auto en localStorage, l'utilisateur est créé en tâche de fond

**Choix** : c)

**Pourquoi** : tester la rétention en 0 friction. Pas besoin d'un compte pour jouer. On peut toujours migrer vers email plus tard via `linkIdentity`.

**Tradeoffs assumés** :
- **Cleared localStorage = compte perdu**. Le user_id et le JWT vivent dans localStorage. Si l'utilisateur clear son navigateur, son compte est orphelin (les données restent en DB mais inaccessibles). Acceptable pour un MVP, problématique à scale.
- **Pas de multi-device** : chaque device = un nouveau user. Idem inacceptable à terme.

**À surveiller** : à partir de ~50-100 joueurs réguliers, ajouter un flow email auth (linkIdentity ou migration manuelle). Voir glossary "Magic Link".

**Implémentation** : `ensureAuth()` dans `src/lib/api.ts`.

---

## ~2026-03-15 — Stack initial : React + Vite + TypeScript + Tailwind + Supabase + Vercel

**Trigger** : démarrer le projet from scratch, choisir une stack moderne et productive.

**Options envisagées** :
- a) Next.js (full-stack, SSR par défaut)
- b) **Vite + React (SPA)** — pas de SSR, pas de routing serveur, ultra rapide en dev
- c) Vue/Svelte au lieu de React → trop de risque de friction pour l'IA + le user

**Choix** : b)

**Pourquoi** :
- Ruzzle = SPA simple (pas de SEO besoin, pas de pages multiples). SSR/SSG inutile.
- Vite = HMR ultra-rapide → itération immédiate. Un changement de code = visible en <100ms dans le navigateur.
- React = plus gros écosystème, plus de support des outils IA, profil le plus standard.
- TypeScript = typage statique, autocomplete, refacto sûres. Quasi-mandatory en 2026.
- Tailwind = utility-first CSS, pas de noms de classes à inventer, pas de fichiers CSS en cascade.
- Supabase = backend complet (DB + Auth + functions) sans serveur à maintenir.
- Vercel = deploy zéro-config pour les sites Vite.

**Tradeoffs** :
- Pas de SSR → premier chargement plus lent (HTML quasi vide, JS doit télécharger et bootstrap). Compense par cache navigateur sur visites suivantes.
- Tailwind = fichier source plus verbeux (`className="flex items-center gap-2 ..."`).
- Supabase = vendor lock-in si on veut migrer plus tard.

**À surveiller** : si Ruzzle veut un blog ou des pages SEO un jour, migration vers Next.js à reconsidérer.
