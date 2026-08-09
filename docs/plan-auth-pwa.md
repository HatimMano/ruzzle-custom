# Plan — Comptes email + PWA + domaine griddle.fr

**Statut** : validé par Hatim le 09/08/2026 (décisions D1-D4 + domaine). Cahier des charges pour implémentation.
**Remplace** l'entrée « Authentification email (magic link) » du backlog (approche magic link abandonnée, cf. D1 ; la question `linkIdentity()` free tier est résolue, cf. 1.3).

---

## 0. État des lieux (vérifié dans le code le 09/08/2026)

Il existe déjà une auth au sens technique : `signInAnonymously()` Supabase ([`api.ts`](../src/lib/api.ts) `ensureAuth`). Chaque joueur a un `user_id` UUID réel dans `auth.users`, avec :

- `profiles(id → auth.users, display_name)` — pseudo aussi mirroré dans `localStorage['griddle:display_name']`
- `daily_results(user_id, date, mode, …)` avec **`unique(user_id, date)`** — 1 soumission/jour
- `player_stats` (streaks, records) maintenu par **trigger** sur insert `daily_results` — le trigger ne rejoue PAS le passé
- Classements jour/semaine/mois via RPC (`top_aggregated_players`, etc.), tout accroché sur `user_id`
- Edge function `submit_daily` : lit le `user_id` depuis le JWT → **fonctionne à l'identique pour un utilisateur email, zéro changement serveur**

Le problème : le JWT anonyme vit dans le localStorage d'UN navigateur sur UNE origin. Clear cache, navigation privée, autre appareil, **ou changement d'URL** (épisode 25/06 : rename `playgriddle` + rollback = identité frôlée pour tous) = nouveau compte orphelin.

Pas de PWA aujourd'hui : ni manifest, ni service worker (`index.html` nu, `public/` = logo + dico).

~4-5 joueurs anonymes actifs. Petit cercle → migration accompagnable au cas par cas.

---

## 1. Décisions validées

### D1 — Auth par **OTP email, code 6 chiffres** (pas magic link, pas password, pas OAuth)

`signInWithOtp({ email })` + saisie du code dans l'app. Raisons :

- **Le magic link est piégé en PWA iOS** : le lien s'ouvre dans Safari, pas dans la PWA installée → la session naît dans le mauvais conteneur de storage (les deux sont séparés). Le code tapé dans l'app naît toujours dans le bon conteneur.
- Zéro mot de passe, zéro flow « oublié », zéro config de redirect URL.
- Login rare en pratique : les sessions Supabase se rafraîchissent des mois via refresh token.

### D2 — **Mur email** pour les nouveaux, **période de grâce** (~2-3 semaines) pour les existants

Nouveau joueur : email + code obligatoires avant de jouer, dès le lancement de la Phase 1.
Joueur existant : continue en anonyme, bandeau insistant « Sécurise ton compte », puis bascule du mur pour tout le monde (1.7).

### D3 — SMTP custom : **Resend (free) + domaine `griddle.fr`**

Le SMTP intégré Supabase est limité à quelques mails/heure **pour tout le projet** — inutilisable. Resend free = 100/j, 3000/mois, largement assez. Nécessite un domaine vérifié (DNS SPF/DKIM) → **acheter `griddle.fr`** (~7-12 €/an, **dispo confirmée le 09/08/2026** — à acheter avant que ça change). Le domaine sert double : envoi d'emails (`code@griddle.fr`) ET URL canonique du jeu à terme. Fallback 0 € si blocage : Brevo single-sender (délivrabilité moyenne).

### D4 — PWA via **`vite-plugin-pwa`** (Workbox), `registerType: 'autoUpdate'`

Pas de service worker artisanal.

---

## 2. ⚠️ Ordre impératif — les deux contraintes qui séquencent tout

**a) Auth AVANT PWA.** Une PWA installée sur iOS a un conteneur de storage **séparé de Safari**. Pousser l'installation avant l'auth = chaque joueur iPhone qui installe repart avec un localStorage vierge = nouveau compte orphelin. On ne communique sur l'installation qu'une fois les emails attachés.

**b) Conversion email AVANT bascule d'origin vers griddle.fr.** Changer l'URL canonique = changer d'origin = les JWT anonymes actuels deviennent inaccessibles depuis la nouvelle URL (leçon du 25/06). Séquence :
1. Acheter le domaine tout de suite (Phase 0) — l'envoi d'emails en a besoin, c'est indépendant de l'origin de l'app.
2. La conversion des joueurs existants se fait sur l'URL actuelle (`ruzzle-custom.vercel.app`).
3. `griddle.fr` peut être ajouté comme **alias supplémentaire** Vercel dès le début (multi-domaines OK) — mais on ne le communique aux joueurs existants qu'une fois leur email attaché. Un joueur converti qui arrive sur griddle.fr se logue avec son email et retrouve tout.
4. Push PWA en dernier, sur griddle.fr.

**Et si la plateforme change encore de nom plus tard (autre domaine que griddle.fr) ?** L'auth email rend le rename bénin : comptes/historique intacts (relogin une fois sur le nouveau domaine), domaine d'envoi Resend indépendant de l'URL. Le seul couplage dur est la **PWA installée** (liée à son origin → nouveau domaine = tout le monde réinstalle) et, plus tard, le TWA Google Play (Digital Asset Links). Conséquence : les phases 0-1 sont insensibles au nom final ; **le nom doit être définitif au moment du push d'installation PWA (Phase 2)**, pas avant. griddle.fr reste un achat no-regret (emails + redirect éventuel).

---

## 3. Phase 0 — Prérequis (~2-3 h + attente DNS)

1. Acheter `griddle.fr` (registrar au choix ; DNS gérables chez Vercel directement).
2. Ajouter `griddle.fr` comme domaine du projet Vercel `griddle` (en PLUS de `ruzzle-custom.vercel.app`, qui reste l'URL communiquée pour l'instant).
3. Compte Resend, vérifier le domaine (SPF + DKIM), créer une API key SMTP.
4. Supabase Auth : brancher le SMTP custom (settings → SMTP), activer le provider Email en mode OTP, régler expiration du code et rate limits par adresse. Personnaliser le template (FROM `code@griddle.fr`, sujet court, le code en gros).

## 4. Phase 1 — Auth email (~1,5 j)

**1.1 UI de connexion** : écran « Ton email » → `signInWithOtp({ email, options: { shouldCreateUser: true } })` → saisie code 6 chiffres → `verifyOtp(type: 'email')`. + écran compte minimal (email affiché, bouton déconnexion). Écran de confirmation de l'adresse avant envoi (piège n°6).

**1.2 Conversion des joueurs existants — le cœur.** Pour un utilisateur **anonyme connecté**, la conversion se fait par `updateUser({ email })` → Supabase envoie un code → `verifyOtp(type: 'email_change')` → **le `user_id` ne change pas**. Historique, streaks, podiums : conservés, zéro migration de données au cas nominal. (Résout la question ouverte du backlog : pas besoin de `linkIdentity()` — réservé aux providers OAuth — ni de tier payant.) UI : bandeau « Sécurise ton compte » → ce flow.

**1.3 Multi-appareils** : le joueur attache son email depuis son appareil **principal** (celui avec le vrai historique), puis se logue avec le même email ailleurs. ⚠ À communiquer explicitement : s'il se logue d'abord sur un appareil secondaire avec `shouldCreateUser: true`, un compte NEUF est créé avec cet email, et l'attache depuis l'appareil principal échouera ensuite (email déjà pris) → fusion admin obligatoire. Consigne : « attache d'abord depuis là où tu joues d'habitude ».

**1.4 Script de fusion admin** (SQL, au cas par cas, jamais en masse) :
```sql
-- doublon → principal, le principal gagne sur les dates en conflit
update daily_results set user_id = :principal where user_id = :doublon
  and date not in (select date from daily_results where user_id = :principal);
delete from daily_results where user_id = :doublon;
-- idem game_results, challenge_results (unique(challenge_id, user_id)), challenges.created_by
-- puis RECALCUL COMPLET de player_stats du principal (fonction SQL à écrire :
-- le trigger existant ne rejoue pas le passé)
-- enfin delete auth.users :doublon (cascade profiles)
```

**1.5 Hydratation au login sur nouvel appareil** : récupérer `display_name` depuis `profiles` (source de vérité ; le localStorage devient un cache), et « déjà joué aujourd'hui » depuis le serveur (aujourd'hui flag localStorage `griddle:daily` — sur un 2e appareil le joueur peut jouer entièrement et se faire jeter au submit par le 409 ; bloquer à l'entrée).

**1.6 Bascule finale** (fin de grâce) : désactiver « Allow anonymous sign-ins » dans Supabase (bloque les nouveaux anonymes ; les sessions anonymes existantes continuent de se rafraîchir) + mur côté client pour les sessions `is_anonymous` restantes.

## 5. Phase 2 — PWA (~1 j)

**2.1** `vite-plugin-pwa` : manifest (name Griddle/Ruzzle — trancher le nom affiché, `display: standalone`, thème dark), icônes générées depuis `logo.svg` : 192/512 + maskable + `apple-touch-icon` (obligatoire iOS).

**2.2 Garde-fous cache — terrain miné connu** (incident Kmano 05/07, bundle stale) : `autoUpdate` + `skipWaiting`/`clientsClaim` ; `sw.js` en `no-cache` dans [`vercel.json`](../vercel.json) (comme `index.html` déjà) ; numéro de version visible dans l'UI ; toast « nouvelle version ».

**2.3 Dictionnaire `words_fr.txt` : NetworkFirst, PAS CacheFirst.** Un dico client stale = mots acceptés localement puis rejetés par l'edge function (qui charge le dico à jour). Réseau d'abord, cache en fallback offline uniquement.

**2.4 UX d'installation** : Android/Chrome = `beforeinstallprompt` + bouton custom ; iOS = pas d'API, modal d'instructions « Partager → Sur l'écran d'accueil ». Consigne : **installer PUIS se connecter une fois dans l'app**.

**2.5 Offline V1** : app shell + jouer (grille générée client-side depuis la date — marche déjà). Submit = réseau requis, pas de queue de resoumission (Background Sync peu fiable iOS ; `dailySession.ts` persiste déjà la partie en cours, rien n'est perdu).

## 6. Phase 3 — hors périmètre, plus tard

Push notifications « le défi t'attend » (iOS ≥ 16.4, PWA installée only), queue submit offline, suppression de compte, changement d'email.

---

## 7. Vision plateforme multi-jeux (type Plato) — impact sur ce plan

**Ce plan est déjà le socle, rien à refaire :**
- Le compte email est **agnostique du jeu** : `auth.users` + `profiles` serviront tel quel à N jeux. C'est LE prérequis d'une plateforme, et c'est exactement ce qu'on construit.
- Le registry de modes ([`src/lib/modes/registry.ts`](../src/lib/modes/registry.ts)) est déjà un embryon de launcher : la rotation dominicale fait déjà tourner 4 moteurs de jeu distincts sous une même identité.
- Le branding est déjà aligné : projet Vercel `griddle`, clés localStorage `griddle:*`, domaine `griddle.fr`.

**Ce qui changera le jour venu (à savoir, PAS à faire maintenant) :**
- **`unique(user_id, date)` sur `daily_results` encode « UN défi par jour »**. Plusieurs jeux quotidiens en parallèle → contrainte à faire évoluer vers `unique(user_id, date, game)` + scoping des classements par jeu. C'est LA charnière de schéma ; toute évolution future du modèle de données doit la garder en tête.
- Les classements agrégés semaine/mois (points, bonus hebdo) sont globaux → deviendront par-jeu, avec éventuel méta-classement.
- `player_stats` est global → stats par jeu.
- Une edge function de validation par famille de jeu (pattern `submit_daily` à dupliquer/générer).
- Architecture front : monorepo, une seule PWA, jeux = modules internes (le modèle Plato). PAS des apps séparées — l'auth partagée et l'install unique sont l'intérêt.

## 8. App stores — pas de réécriture, des wrappers

La PWA n'est **pas** listable telle quelle sur l'App Store, mais le codebase se réutilise à ~95 % :

| Store | Voie | Coût | Risque |
|---|---|---|---|
| **Google Play** | TWA (Trusted Web Activity) via PWABuilder/Bubblewrap — littéralement la PWA emballée, + fichier Digital Asset Links sur griddle.fr | 25 $ one-shot (compte dev) | Quasi nul |
| **Apple App Store** | Wrapper **Capacitor** (WKWebView) autour du même code web | 99 $/an + Xcode + review | Guideline 4.2 « minimum functionality » (Apple rejette les « sites emballés ») — les **jeux** passent généralement bien, surtout avec 2-3 touches natives (haptique, partage natif) |

Ordre logique : PWA d'abord (gratuit, suffisant pour le cercle actuel), stores seulement si la plateforme grossit. Ce qui changerait avec les stores : push natif (meilleur que web push iOS), et si monétisation in-app un jour → IAP Apple obligatoire (commission 15-30 %).

---

## 9. Ce que ça demande aux joueurs

| Qui | Action | Durée |
|---|---|---|
| Existant, 1 appareil | Email + code, une fois, depuis son navigateur habituel | 1 min |
| Existant, multi-appareils | Attacher l'email sur l'appareil PRINCIPAL d'abord, puis login ailleurs ; fusion sur demande | 3 min |
| Nouveau | Email + code au premier lancement | 1 min |
| iPhone qui installe la PWA | Installer, puis se connecter une fois dedans | 2 min |

Règle à annoncer : **un email par joueur** (email partagé = un seul compte = une seule soumission/jour).

## 10. Risques

1. **Codes OTP en spam** — risque n°1 en pratique. Mitigé par Resend + domaine propre ; prévenir de checker les spams la 1re fois.
2. **Rate limit email** — spam de « renvoyer le code » peut bloquer un joueur ; login rare (sessions longues), soigner le message d'erreur.
3. **Service worker = staleness** — le risque technique principal (cf. 2.2, incident du 05/07 déjà vécu sans SW).
4. **⚠️ Ne JAMAIS purger les vieux comptes anonymes** post-migration : `on delete cascade` → leurs `daily_results` disparaissent → **les podiums historiques se réécrivent** (semaine/mois/records). Ils sont inertes et gratuits : on les garde.
5. **Fusion = arbitrages** : dates en conflit droppées côté doublon → les rangs historiques de ces jours peuvent bouger. Cas par cas.
6. **Email mal tapé à l'attache** → compte lié à une adresse inexistante. Écran de confirmation avant envoi.
7. **Login secondaire avant attache principale** (1.3) → compte neuf + fusion forcée. Communication préventive.
8. Pendant la grâce, des orphelins peuvent encore se créer — borné dans le temps.

## 11. Effort

| Phase | Effort |
|---|---|
| 0 — Domaine + Resend + config Supabase | 2-3 h (+ attente DNS) |
| 1 — Auth + conversion + fusion | ~1,5 j |
| 2 — PWA | ~1 j |
| **Total** | **~2,5-3 j de dev** + période de grâce en ops |
