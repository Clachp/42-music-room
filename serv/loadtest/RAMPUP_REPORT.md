# Ramp-up report — Music Room API

Date : 2026-07-22
Fichier brut correspondant : `results/20260722-135117.txt`

## 1. Caractéristiques de la machine

| Caractéristique | Valeur |
|---|---|
| Type | VM on-premise (VirtualBox / Oracle) — pas de cloud |
| OS | Ubuntu 24.04 LTS |
| CPU | 2 vCPU |
| RAM | 7,6 Go (dont ~3 Go disponibles hors cache) |
| Backend | Bun (`Bun.serve`) + Prisma + PostgreSQL, chaque service dans son propre conteneur Docker |

## 2. Paramètres du test

| Paramètre | Signification |
|---|---|
| `c` | Concurrence : nombre de requêtes envoyées **en parallèle** au même instant (`curl \| xargs -P c`) |
| `n` | Nombre total de requêtes envoyées pour ce palier (`n = c × multiplicateur`, plancher à 30) |
| Paliers testés | `c` ∈ {1, 5, 10, 25, 50, 100, 150} |
| Endpoint Auth | `POST /api/login` (hash bcrypt + génération JWT + écriture DB) |
| Endpoint Room | `GET /rooms?userId=...` (lecture Prisma) |
| Endpoint Delegation | `GET /delegations` (lecture Prisma, JWT vérifié) |
| Données de test | 20 comptes utilisateurs vérifiés, 1 room, 1 délégation (voir `seed.sh`) |
| Outil | Rafales `curl` parallèles depuis le conteneur `apache_bench` (réseau Docker interne) |

## 3. Colonnes de résultats

| Colonne | Calcul | Signification |
|---|---|---|
| `req/s` | `n / durée_totale` | Débit agrégé sur tout le palier (toutes requêtes confondues) |
| `ms/req` | `(durée_totale × 1000) / n` | Temps moyen par requête **au niveau du palier**, mathématiquement égal à `1000 / req/s`. **Ce n'est pas une latence individuelle mesurée par requête** — le script ne capture pas le temps de réponse de chaque requête individuellement, seulement le temps total du palier. |
| `ok/n` | Nombre de requêtes ayant reçu un code HTTP `200` sur le total envoyé | |
| `failed` | `n - ok` | Requêtes n'ayant pas reçu de `200` (code d'erreur ou timeout) |
| `(Xs total)` | Durée réelle mesurée du palier (`/proc/uptime`, résolution 0,01s) | |

## 4. Résultats

### Room — `GET /rooms?userId=...`

| c | n | req/s | ms/req | ok/n | failed |
|---:|---:|---:|---:|---:|---:|
| 1 | 30 | 56,60 | 17,6 | 30/30 | 0 |
| 5 | 100 | 121,95 | 8,2 | 100/100 | 0 |
| 10 | 200 | 178,57 | 5,6 | 200/200 | 0 |
| 25 | 500 | 178,57 | 5,6 | 500/500 | 0 |
| 50 | 1000 | 215,05 | 4,6 | 1000/1000 | 0 |
| 100 | 2000 | 267,73 | 3,7 | 2000/2000 | 0 |
| 150 | 3000 | 433,52 | 2,3 | 3000/3000 | 0 |

### Delegation — `GET /delegations`

| c | n | req/s | ms/req | ok/n | failed |
|---:|---:|---:|---:|---:|---:|
| 1 | 30 | 214,28 | 4,6 | 30/30 | 0 |
| 5 | 100 | 416,66 | 2,4 | 100/100 | 0 |
| 10 | 200 | 434,78 | 2,3 | 200/200 | 0 |
| 25 | 500 | 480,76 | 2,0 | 500/500 | 0 |
| 50 | 1000 | 375,93 | 2,6 | 1000/1000 | 0 |
| 100 | 2000 | 367,64 | 2,7 | 2000/2000 | 0 |
| 150 | 3000 | 418,41 | 2,3 | 3000/3000 | 0 |

### Auth — `POST /api/login`

| c | n | req/s | ms/req | ok/n | failed |
|---:|---:|---:|---:|---:|---:|
| 1 | 30 | 11,45 | 87,3 | 30/30 | 0 |
| 5 | 50 | 14,53 | 68,8 | 50/50 | 0 |
| 10 | 100 | 13,51 | 74,0 | 100/100 | 0 |
| 25 | 250 | 16,58 | 60,2 | 250/250 | 0 |
| 50 | 500 | 9,34 | 106,9 | 500/500 | 0 |
| 100 | 1000 | 12,11 | 82,5 | 1000/1000 | 0 |
| 150 | 1500 | 12,98 | 77,0 | 1499/1500 | 1 |

## 5. Comment reproduire

```bash
cd serv
docker compose up -d --build loadtest
bash loadtest/seed.sh
bash loadtest/rampup.sh
```

Résultat brut horodaté dans `serv/loadtest/results/`.
