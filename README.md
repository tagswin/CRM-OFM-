# Roster

CRM web pour les agences qui gèrent des créatrices de contenu. Plusieurs agences, chacune avec son équipe. Français et anglais, thème clair et sombre.

Le produit a été décrit pour le constructeur Base44. Cette base de code en est l'équivalent auto-hébergé : Next.js (App Router), TypeScript, Tailwind, PostgreSQL (compatible Neon) via Prisma, déployable sur Vercel.

## Démarrage

```bash
npm install
cp .env.example .env
# Renseigner DATABASE_URL et AUTH_SECRET
npx prisma migrate deploy
npm run dev
```

`npm run build` régénère le client Prisma, applique les migrations (`prisma migrate deploy`), puis construit l'application. Sur Vercel, `DATABASE_URL` au moment du build doit être la chaîne directe (sans pooler). `npm run lint` et `npm run typecheck` vérifient le code.

## Base de données

`DATABASE_URL` est une URL PostgreSQL.

- En exécution (Vercel, `npm run dev`) : la chaîne **poolée** Neon, avec `sslmode=require`.
- Pour `prisma migrate deploy` : la chaîne **directe** (sans le pooler). Neon refuse souvent les migrations sur l'hôte poolé.

Les migrations sont dans `prisma/migrations`. Aucune donnée d'exemple n'est insérée.

## Authentification

Session par cookie `roster_session` (httpOnly, 30 jours). Inscription par email et code à 6 chiffres, connexion email + mot de passe, mot de passe oublié, connexion Google optionnelle.

Le retour après connexion ne suit que un chemin interne de l'application (`/app/...`), jamais une adresse externe.

- Google : `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET`. URI de redirection autorisée : `{APP_URL}/api/auth/google/callback`. Si l'une des deux variables est vide, le bouton Google n'apparaît pas.
- Emails : `RESEND_API_KEY` (prioritaire) ou SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`). Sans fournisseur, les codes sont écrits dans le journal du serveur hors production, et l'envoi échoue en production.
- `APP_ADMIN_EMAILS` : emails séparés par des virgules. Ils reçoivent le drapeau d'administrateur de l'application (l'ancien rôle admin Base44), revérifié à chaque session.

## Déploiement Vercel

1. Créer un projet Vercel pointé sur ce dépôt.
2. Renseigner les variables de `.env.example`. `APP_URL` doit être l'origine https publique, sans slash final.
3. `CRON_SECRET` : Vercel Cron appelle `GET /api/cron/moteur-campagnes` une fois par jour à 08:00 UTC (`0 8 * * *` dans `vercel.json`, limite du plan Hobby) avec `Authorization: Bearer <CRON_SECRET>`. Ce passage reprend chaque campagne en cours et la fait avancer tant qu'il reste du travail prêt depuis la veille. Une campagne encore bloquée sur un run Apify non terminé attend le webhook Apify ou le passage du lendemain.
4. La commande de build exécute `prisma migrate deploy`. La variable `DATABASE_URL` du build doit être la chaîne directe.

## Assistant MCP

Une clé API relie un assistant au compte de l'utilisateur qui l'a créée. Les outils appliquent les mêmes droits d'équipe que l'interface.

1. Ouvrir **Mon compte**, section **Clés API**.
2. Donner un nom et créer la clé. Le secret complet (`rst_` suivi d'au moins 32 caractères) s'affiche une seule fois. La base ne garde que son empreinte SHA-256, un préfixe, et la date de dernière utilisation.
3. Connecter le client à `https://roster-lilac.vercel.app/api/mcp` (transport HTTP streamable). En-tête `Authorization: Bearer rst_...`. L'en-tête `X-API-Key` est aussi accepté.
4. Révoquer une clé dans la même section. Une clé révoquée ou inconnue reçoit HTTP 401.

Exemple pour un client qui prend une URL et des en-têtes :

```json
{
  "mcpServers": {
    "roster": {
      "url": "https://roster-lilac.vercel.app/api/mcp",
      "headers": {
        "Authorization": "Bearer rst_..."
      }
    }
  }
}
```

Aucune variable d'environnement supplémentaire. Le point d'entrée est sans session MCP (une requête, une réponse) et sa durée maximale est de 60 secondes.

## Logo

Le fichier attendu est `public/Roster.png`. Un monogramme de remplacement est déjà à cet emplacement : remplacez-le par le logo fourni, même nom, même chemin. Il sert de favicon, d'en-tête et d'icône de barre latérale.

## Variables à configurer

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | PostgreSQL |
| `APP_URL` | Origine publique |
| `AUTH_SECRET` | Sessions et URLs de fichiers signées |
| `APP_ADMIN_EMAILS` | Admins de l'application |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Connexion Google |
| `RESEND_API_KEY` ou `SMTP_*` | Codes et réinitialisation |
| `APIFY_TOKEN` | Campagnes Instagram. Sans jeton, l'app démarre ; un lancement renvoie « APIFY_TOKEN manquant » |
| `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL` | Coach Outreach GPT (API compatible OpenAI) |
| `CRON_SECRET` | Cron du moteur de campagnes |
| `FEEDBACK_API_KEY` | Sync des retours. Vide = clé publique prévue par le cahier |
| `APP_ID` | Identifiant envoyé avec la sync des retours |

Le flux de pop-ups est une constante (`POPUP_FEED_URL` dans `src/lib/popups.ts`) : `https://roster-pop-flow.base44.app/functions/popupFeed`. S'il ne répond pas, aucun pop-up ne s'affiche.

## Équivalences Base44

- Entités et règles de ligne (`created_by_id`, règle d'équipe) : tables Prisma et contrôles dans les routes serveur. Les listes appliquent la règle côté serveur.
- Fonctions Deno / service role : routes `POST /api/functions/<nom>` et `POST /functions/apifyCampaignWebhook` (URL exigée par Apify). Le rôle service est le serveur Prisma, pas un client.
- Pages d'auth Base44 : routes `/login`, `/signup`, `/forgot-password`, `/reset-password`.
- Secrets : variables d'environnement.
- Rôle admin de l'app : `isAppAdmin`, dérivé de `APP_ADMIN_EMAILS`.
- `UploadPrivateFile` / `CreateFileSignedUrl` : table `PrivateFile` (octets en base) et URL signée HMAC (`AUTH_SECRET`), valable 300 s pour l'activité des catégories et 600 s pour Outreach GPT.
- `InvokeLLM` : `POST {LLM_BASE_URL}/chat/completions`.
- Automatisation planifiée : cron Vercel, pas un workflow Base44.
- Modules `base44/shared` et consignes `base44/functions/analyzeOutreach` : ces chemins sont conservés. Les consignes du coach ne sont jamais envoyées au navigateur.
- `PlanGate` : la fonctionnalité « recrutement » est ouverte à toutes les offres, comme le cahier le précise. Une fonctionnalité non listée reste ouverte.
- Les délais « 6 s puis 5 s » de la lecture des liens 18+ sont des délais d'abandon de `fetch` (`AbortSignal.timeout`), pas des pauses, pour rester dans le budget d'une fonction serverless.
- `synced_at` vide du cahier est `null` en base.
- La colonne « Accounts » n'est pas traduite : le libellé reste « Accounts » dans les deux langues.
