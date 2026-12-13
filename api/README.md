# API Pollution

API Node.js / Express / Sequelize connectée à la base PostgreSQL `pollution-db` créée par le blueprint Render (`render.yaml` à la racine du dépôt). Elle expose le CRUD des pollutions et la gestion des utilisateurs utilisés par le front.

## Configuration

Aucun identifiant ni secret n'est écrit dans le code : l'API les lit dans des variables d'environnement.

| Variable | Rôle | Sur Render | En local |
|---|---|---|---|
| `DATABASE_URL` | connexion à la base | fournie par le blueprint (URL *interne*) | URL **externe** de la base |
| `JWT_SECRET` | secret qui signe les jetons (32 caractères minimum) | généré par le blueprint (`generateValue`) | à générer, voir ci-dessous |
| `JWT_EXPIRES_IN` | durée de vie d'un jeton, `1800s` par défaut | non définie | facultative |

- **En local** : copier `.env.example` en `.env` et le remplir. Le fichier `.env` est ignoré par git : il ne doit jamais être commité. Pour fabriquer un `JWT_SECRET` :

  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```

- **Sur Render** : après un déploiement de ce blueprint, vérifier dans le service `pollution-api` → **Environment** que `JWT_SECRET` existe. L'API refuse de démarrer sans lui.

L'URL externe se trouve dans le dashboard Render : base `pollution-db` → bouton **Connect** → onglet **External** → *External Database URL*.

## Créer les tables

Les tables sont créées par les scripts du dossier [`sql/`](sql/), pas par l'API. Dans pgAdmin : clic droit sur la base → **Query Tool**, ouvrir le script, puis l'exécuter (F5).

| Script | Effet |
|---|---|
| [`create-table-pollution.sql`](sql/create-table-pollution.sql) | supprime puis recrée la table `pollution`, et insère 5 pollutions de démonstration |
| [`add-severity-index-to-pollution.sql`](sql/add-severity-index-to-pollution.sql) | ajoute la colonne `severity_index` à une table `pollution` **existante**, sans supprimer ses lignes |
| [`create-table-users.sql`](sql/create-table-users.sql) | supprime puis recrée la table `users` (vide) |

Chaque script ne touche qu'à sa propre table : il suffit de lancer celui de la table à créer, sans perdre les données de l'autre.

**Base déjà en service ?** Ne relancez pas `create-table-pollution.sql` : il efface les pollutions. Pour la colonne de l'indice de dangerosité (`severity_index`, ajoutée après la première version de la table), lancez `add-severity-index-to-pollution.sql` : les pollutions existantes reçoivent l'indice 0 (niveau « Faible »), sauf les 5 pollutions de démonstration qui retrouvent leur indice d'origine. Lancez-le **avant** de déployer cette version de l'API, qui refuse de démarrer si la colonne manque.

Les colonnes sont en snake_case (`observation_date`, `first_name`…) ; Sequelize les convertit vers les champs du front (`observationDate`, `firstName`…).

## Lancer en local

```bash
npm install
npm run dev
```

Au démarrage, la console doit afficher `Connected to the database.` puis `Server is running…`. Sinon, l'API s'arrête avec la cause :

- `Unable to connect to the database: …` : URL, mot de passe, hôte ou SSL incorrect ;
- `The "pollution" table is not ready (…)` (ou `"users"`) : la table n'existe pas ou n'a pas les bonnes colonnes, il faut exécuter le script SQL indiqué (pour la table `pollution`, le message propose aussi le script qui conserve les lignes existantes).

Pour afficher les requêtes SQL envoyées par Sequelize, ajouter `DB_LOGGING=true` dans le `.env`.

Les tests de l'authentification (sans base de données) se lancent avec `npm test`.

## Authentification par jeton (JWT)

Le client se connecte (`POST /api/users/login`) ou s'inscrit (`POST /api/users`) : l'API répond avec l'utilisateur dans le corps JSON et un **jeton d'accès** dans l'en-tête `Authorization: Bearer <jeton>`. Le client renvoie ce jeton dans le même en-tête à chaque requête.

- Le jeton est un JWT signé en **HS256** avec `JWT_SECRET`. Son contenu (lisible par quiconque le détient, il n'est pas chiffré) : `sub` (id de l'utilisateur), `name`, `email`, `iat` et `exp`. **Jamais de mot de passe.**
- Il expire après `JWT_EXPIRES_IN` (30 minutes par défaut) : sa durée de vie est courte pour limiter ce qu'un jeton volé permet.
- Le mot de passe est vérifié avec `scrypt` (intégré à Node.js) et n'est jamais renvoyé ; il n'y a pas de jeton de rafraîchissement (facultatif dans le sujet) : un jeton expiré oblige à se reconnecter.
- CORS expose l'en-tête `Authorization` (`exposedHeaders`), sans quoi le navigateur ne laisserait pas le front lire le jeton.

Le middleware `checkJwt` ([`src/routes/jwtMiddleware.ts`](src/routes/jwtMiddleware.ts)) vérifie le schéma `Bearer`, la signature et l'expiration, puis donne les données du jeton à la route (`req.token`). Sinon il répond **401** avec un message en français et `WWW-Authenticate: Bearer`.

| Route | Accès |
|---|---|
| `POST /api/users/login`, `POST /api/users` | public (c'est ici qu'on obtient le jeton) |
| `GET /api/users`, `DELETE /api/users/:id` | jeton requis |
| toutes les routes de `/api/pollutions` (et `/api/pollution`) | jeton requis |
| `GET /`, `GET /health` | public |

### Scénarios de test (Postman)

Les routes du sujet s'appellent ici `/api/users/...` (le code est en anglais). Variable Postman conseillée : `{{baseUrl}}` = `http://localhost:3000`.

| Cas | Requête | Résultat attendu |
|---|---|---|
| 1 | `POST {{baseUrl}}/api/users/login` avec `{ "username": "…", "password": "…" }` | **200**, en-tête `Authorization: Bearer eyJ…`, corps JSON sans mot de passe ni `passwordHash` |
| 2 | `GET {{baseUrl}}/api/pollutions` avec `Authorization: Bearer <jeton>` | **200** |
| 3 | `GET {{baseUrl}}/api/pollutions` sans en-tête `Authorization` | **401** `Authentification requise.` |
| 4 | idem avec `Authorization: <jeton>` (sans `Bearer `), ou avec un caractère du jeton modifié | **401** (`L'en-tête Authorization doit avoir la forme…` / `Le jeton est invalide.`) |
| 5 | `JWT_EXPIRES_IN=5s` dans `.env`, redémarrer, se connecter, attendre 6 s, puis `GET /api/pollutions` | **401** `Le jeton a expiré.` |

Astuce Postman pour le cas 1 : dans l'onglet *Scripts → Post-response* de la requête de connexion, `pm.collectionVariables.set("token", pm.response.headers.get("Authorization").replace("Bearer ", ""))` mémorise le jeton, qu'on utilise ensuite avec `Bearer {{token}}`.

## Routes

### Pollutions

Préfixe : `/api/pollutions` (aussi disponible en `/api/pollution`). **Toutes ces routes demandent un jeton** (`Authorization: Bearer <jeton>`) : sans lui, 401.

| Requête | Corps envoyé | Réponse |
|---|---|---|
| `GET /api/pollutions` | — | 200 + liste, de l'observation la plus récente à la plus ancienne |
| `GET /api/pollutions/:id` | — | 200 + la pollution, ou 404 |
| `POST /api/pollutions` | pollution sans `id` | 201 + la pollution créée (avec son `id`), ou 400 |
| `PUT /api/pollutions/:id` | pollution complète | 200 + la pollution modifiée, 400 ou 404 |
| `DELETE /api/pollutions/:id` | — | 204 sans contenu, ou 404 |

Les données sont validées par l'API (champs requis, type connu, indice de dangerosité, coordonnées, date non future, URL de photo) : une erreur 400 renvoie `{ "message": "…" }` avec les messages en français.

`severityIndex` est l'indice de dangerosité : un **nombre entier de 0 à 1000**, obligatoire. L'API ne stocke que ce nombre ; c'est le front qui en déduit le niveau affiché (0-20 Faible, 21-50 Modérée, 51-100 Élevée, 101 et plus Dangereuse).

### Utilisateurs

| Requête | Corps envoyé | Réponse |
|---|---|---|
| `POST /api/users` | `username`, `password`, `firstName`, `lastName`, `email` | 201 + l'utilisateur créé et son jeton (en-tête `Authorization`), 400 si invalide, 409 si le login ou l'email est déjà pris |
| `POST /api/users/login` | `username`, `password` | 200 + l'utilisateur et son jeton (en-tête `Authorization`), ou 401 |
| `GET /api/users` | — | 200 + liste, triée par nom (jeton requis) |
| `DELETE /api/users/:id` | — | 204 sans contenu, ou 404 (jeton requis) |

- Le mot de passe n'est jamais stocké ni renvoyé : la base ne contient que son empreinte (`scrypt` avec un sel aléatoire, intégré à Node.js).
- L'email est enregistré en minuscules, pour qu'une même adresse ne puisse pas servir deux fois.
- La connexion ne crée pas de session côté serveur : tout repose sur le jeton (voir plus haut).

## Se connecter avec pgAdmin

Dans le dashboard Render, ouvrir la base `pollution-db` → **Connect** → onglet **External**, puis dans pgAdmin : clic droit sur *Servers* → **Register** → **Server…**

| Onglet | Champ | Valeur |
|---|---|---|
| General | Name | `Render - pollution-db` (au choix) |
| Connection | Host name/address | le **hostname externe** : `dpg-…-a.oregon-postgres.render.com` |
| Connection | Port | `5432` |
| Connection | Maintenance database | le nom de la base (`pollution_db…`, tel qu'affiché par Render) |
| Connection | Username | l'utilisateur (`pollution_user…`, tel qu'affiché par Render) |
| Connection | Password | le mot de passe affiché par Render |
| Parameters | SSL mode | `require` |

Les deux erreurs les plus fréquentes :

1. **Utiliser le hostname interne** (`dpg-…-a`, sans `.oregon-postgres.render.com`) : il ne fonctionne que depuis les services hébergés sur Render.
2. **Oublier `SSL mode = require`** : Render refuse les connexions externes non chiffrées.

Les tables se trouvent ensuite dans *Databases → (la base) → Schemas → public → Tables* (clic droit sur une table → **View/Edit Data**).

Si la connexion échoue encore, vérifier dans Render que la base est bien disponible (les bases gratuites expirent au bout de 30 jours) et que la rubrique **Access Control** autorise les connexions externes.
