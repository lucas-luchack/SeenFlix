# SeenFlix

Une petite appli pour chercher des films et des séries, et garder sous la main ceux qu'on aime.
On peut s'inscrire, se connecter, chercher n'importe quel titre (via TMDB) et gérer sa liste de favoris.
Il y a aussi un bonus : on peut marquer une œuvre comme vue et lui mettre une note.

Projet Web R&I 2A, réalisé par Lucas Espiet, Thibault Latxague et Asad-Ur Remhan.

## Prérequis

- [Bun](https://bun.sh) 1.x : il sert à la fois de runtime, de gestionnaire de paquets et de lanceur de tests
- Une clé API [TMDB](https://www.themoviedb.org/settings/api) (gratuite)

Pas de base de données à installer : on utilise SQLite, qui tient dans un simple fichier.

## Lancer le projet

**Backend** (port 3000)

```bash
cd backend
cp .env.example .env      # puis renseigner TMDB_API_KEY et JWT_ACCESS_SECRET
bun install
bun run db:generate       # génère le client Prisma
bun run db:reset          # crée la base et applique les migrations
bun run db:seed           # ajoute le compte de démo
bun run dev
```

**Frontend** (port 5173), dans un autre terminal

```bash
cd frontend
bun install
bun run dev
```

Ensuite, ouvrir http://localhost:5173 et se connecter avec le compte de démo :
**`alice@example.org` / `Passw0rd!`**

La doc de l'API (Swagger) est disponible sur http://localhost:3000/docs.

## Architecture

```mermaid
flowchart LR
    U[Navigateur] --> F[Frontend<br/>Vue 3 + Pinia + Vue Router]
    F -- REST + JWT --> B[Backend<br/>Express 5 + Zod]
    B -- Prisma --> D[(SQLite)]
    B -- cache LRU 10 min --> T[API TMDB]
```

- **`frontend/`** : une SPA Vue 3. Pinia stocke la session (tokens dans le `localStorage`) et Vue Router redirige vers le login quand on essaie d'ouvrir une page protégée.
- **`backend/src/`** : découpé en `routes` → `services` → `prisma`, avec des `middlewares` pour l'auth, la validation Zod et les erreurs. Toutes les erreurs ressortent sous la même forme : `{ error: { message, code } }`.
- **Auth** : un access token JWT court (15 min) et un refresh token plus long (7 j), renouvelé à chaque `/auth/refresh` (rotation). Les mots de passe sont hashés avec `Bun.password` (argon2id, plus robuste que le bcrypt suggéré dans le sujet).
- **Recherche** : le backend sert de proxy vers TMDB et garde les réponses en cache (LRU, TTL de 10 min). Chaque requête écrit dans les logs si c'est un `HIT` ou un `MISS`.

## Tests et qualité

```bash
cd backend && bun run test:coverage    # tests unitaires + intégration, avec couverture
cd frontend && bunx vitest run         # tests des composants et des stores
```

À chaque push et à chaque PR, la CI GitHub Actions (`.github/workflows/ci.yml`) lance le lint, le typecheck, les tests et la couverture sur les deux projets.

Pour travailler sur le dépôt (branches, format des commits), tout est expliqué dans [CONTRIBUTING.md](CONTRIBUTING.md).
