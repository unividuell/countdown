## Running locally

The default local setup needs **no OAuth client and no credentials** — it signs in through the
auth lib's test-user picker (see step 3). Use the GitHub App only to replay the production login
locally (see "Real GitHub login" below).

1. Start Postgres + the app, granting a test user super-admin in the same command:
   ```bash
   cd core && SUPER_ADMINS=test:bender ./mvnw spring-boot:run
   ```
   Spring Boot's docker-compose support brings up `compose.yaml` from the repo root
   (Postgres 18 + pgAdmin). It finds it via `spring.docker.compose.file: ../compose.yaml`
   in `application.yaml`, because the file sits one level above this module.

   **From IntelliJ:** use the shared *CoreApplication* configuration (`.run/` at the repo root)
   rather than the one the IDE offers to generate. The only thing it does differently is set the
   working directory to `core/`, and that is the whole difference between booting and
   `'files' content [../compose.yaml] must exist` — an IDE run configuration starts in the project
   root, where `../compose.yaml` points above the repo. Add `SUPER_ADMINS` to its
   environment for the same effect as the command above.

   The variable has to be on the start command, not exported afterwards:
   `unividuell.auth.roles.super-admin` is bound when the context starts, so a running app never
   picks it up. Its value is a comma-separated list of `provider:login` entries granted
   `ROLE_SUPER_ADMIN`; an entry without its provider prefix refuses to start.

   **Two worktrees share one container.** `compose.yaml`'s `name: countdown` is fixed on purpose
   (see the comment above it), which also means two backends started from two different worktrees
   of this repo bring up the *same* Postgres container — Spring's docker-compose support skips
   bring-up when a matching one is already running, so the second session silently attaches to the
   first session's container. When that first session's `./mvnw spring-boot:run` stops and tears
   the stack down, the second session starts failing every request with `Connection refused`, for a
   reason nothing in that session's own logs explains. `docker compose -p countdown ps` shows
   whether Postgres is still there before you go looking for a bug in the app.
2. Why that login is **not optional**: without it you cannot create a Spielgemeinschaft at
   all. The variable is wired through `application.yaml` under that exact name, where it
   defaults to **empty** — so with nothing set, nobody holds the role.
   Creating a community requires the `community_creation_allowed` clearance or super-admin,
   no test user carries the clearance, and the only way to grant it is the super-admin area
   (`/super-admin/users`) — which needs a super-admin. So without this step every
   `POST /api/communities` answers `403`.
   With the test-login picker on (the default), the value must name a test user from step 3
   with the `test:` prefix — not your own GitHub login. Matching is case-insensitive, so
   `test:bender` finds `Bender`.
   `.claude/launch.json`'s `backend` configuration already sets `SUPER_ADMINS=test:bender`,
   so starting from there needs none of this.
   The ranking row on a community home starts at all zeros and fills up as members play rounds —
   there is no stand-in for game points any more, in no environment.
3. Sign in at `http://localhost:8080/login/start` — the picker offers twelve Futurama test users
   (`Fry`, `leela`, `Bender`, `prof`, `amy`, `hermes`, `zoidberg`, `scruffy`, `zapp`,
   `kif`, `nibbler`, `mom`); a test user's row is created the first time it is picked. Afterwards
   `GET /api/me` returns the provisioned user (or `401` when not signed in). Pick the user from
   step 2 to get the super-admin, then clear any other test user for community creation under
   `/super-admin/users` — the clearance is read live, so it takes effect without a re-login. A
   test user is listed there only after its first sign-in.

When developing against the `webapp-vue` SPA (the normal setup), start the SPA too and use
`http://localhost:5173` instead — Vite proxies `/api`, `/oauth2`, `/login` and `/logout` to
this backend. See `webapp-vue/README.md`.

### Real GitHub login

To exercise the production login instead of the picker, sign in through the organisation's GitHub
App. Its redirect URIs already include `http://localhost:5173/login/oauth2/code/github` (through
the SPA) and `http://localhost:8080/login/oauth2/code/github` (the backend alone). Its client
secret is the production one: keep it in this shell only, never in a file.

```bash
export GITHUB_CLIENT_SECRET=…   # the GitHub App's client secret
cd core && SPRING_SECURITY_OAUTH2_CLIENT_REGISTRATION_GITHUB_CLIENTSECRET="$GITHUB_CLIENT_SECRET" ./mvnw spring-boot:run \
  -Dspring-boot.run.arguments="--spring.security.oauth2.client.registration.github.client-id=Iv23liJTgm6EeJ6XshRh --unividuell.auth.test-login.enabled=false"
```

The secret goes in as an environment variable rather than a start argument, so it stays out of
the process list. With the test login off, `/login/start` sends you on to GitHub.

## `guess-hue`: checking the dataset

The production dataset doesn't live in the repo (see
[game-content.md](../.claude/guidelines/game-content.md)). There is no test that grades it.
What can be checked mechanically — every field present and typed, `hue` in `0..359`,
`saturation` and `lightness` in `0.0..1.0`, a `YYYY-MM-DD` date, a non-blank description —
the app checks while parsing, on every single start. Whether the texts are any good is
looked at, not asserted.

So the check is: point the app at the buffer file and read its first `guess-hue` log line.
The buffer file lives in the main checkout, so a relative path from a worktree won't reach
it; `./scripts/guess-hue-dataset.sh decrypt` prints the absolute one (also in its error
message, if the file is already there).

```bash
./scripts/guess-hue-dataset.sh decrypt   # prints "Decrypted to: <path>"
cd core && GUESS_HUE_DATASET_PATH=<path from the script output> ./mvnw spring-boot:run
```

It either names the dataset and how it is composed —
`guess-hue loaded 118 entries from … — 70 from 2024-03-03, 48 from 2026-08-16` — or it
refuses to start and names the entry index and the field that is wrong. That line is also
the only place the current entry counts live; no document repeats them.

Locally, without a mounted dataset, the app runs on `games/guess-hue/dataset.sample.yaml`; under
`production` and `staging` it refuses to start instead.

### Using the real dataset locally

The six-entry sample is enough to start `guess-hue`, but not to judge the game. Anyone
working on it can load the real dataset locally before ever deploying:

```bash
./scripts/guess-hue-dataset.sh decrypt
export GUESS_HUE_DATASET_PATH=…   # the path the script prints
cd core && ./mvnw spring-boot:run
```

`.claude/launch.json`'s `backend` configuration does both steps for you, through
`./scripts/guess-hue-dataset.sh dev-path` — so a fresh worktree starts on the real dataset
without any setup. The age key stays the gate: `dev-path` prints an empty path on a machine that
cannot decrypt, and the backend then runs on the sample, because not everyone needs the key and
every extra plaintext copy on another machine is one more risk. Both entry points write the
plaintext to the main checkout's gitignored `.local/`, never into a worktree, and neither ever
overwrites a buffer file that is already there — that file is the one `encrypt` reads back, so it
may hold entries the cipher doesn't have yet.

This needs an age key (see [game-content.md](../.claude/guidelines/game-content.md)).
Without one, everything else keeps working — only this one convenience doesn't. The
decrypted file lands gitignored in the main checkout under `.local/games/guess-hue/dataset.yaml`
and is never committed.

## `spot-object`: term list, the two Maps keys, and the signing secret

Four environment variables, same "fails fast rather than looking healthy" rule as `guess-hue`:

- `SPOT_OBJECT_TERMS_PATH` — path to the decrypted term list. Empty means the bundled sample;
  under `production`/`staging` that refuses to start (see `SpotObjectConfiguration`). Handed
  over exactly like the `guess-hue` dataset: paste the real terms into
  `.local/games/spot-object/terms.yaml` in the **main checkout** (never a worktree), run
  `./scripts/spot-object-terms.sh encrypt`, then commit the resulting
  `deploy/games/spot-object/terms.sops.yaml`. **Never commit a real term in plaintext** — see
  [game-content.md](../.claude/guidelines/game-content.md). Locally,
  `./scripts/spot-object-terms.sh dev-path` (wired into `.claude/launch.json`) decrypts on
  demand and answers empty on a machine without the age key, same as `guess-hue`'s script.
- `SPOT_OBJECT_MAPS_API_KEY` — the **browser** key: handed to the client via
  `GET /api/spot-object/config` for the Maps JavaScript API, and also embedded (still
  server-side) in the signed `/api/spot-object/shot` redirect the browser follows to fetch a
  tip's still image — see "Which key goes where" below for why that one is the browser key and
  not the server one. No default in `production`/`staging`: missing it fails the boot instead
  of shipping a board that cannot draw a map. In Google Cloud Console, enable **Maps JavaScript
  API** and **Street View Static API** on the project, then create a key restricted to **HTTP
  referrers** — `https://daily.unividuell.org/*` for prod, `https://nightly.unividuell.org/*` for
  staging. It is referrer-restricted *by design*: anything handed to a browser must be, so it
  cannot be replayed from anywhere else.
- `SPOT_OBJECT_SERVER_MAPS_API_KEY` — the **server** key: used only by `GoogleCountryLookup`'s
  own metadata and reverse-geocoding calls, never sent to a client. No default either. A
  **separate credential from the browser key on purpose** — those calls are server-to-server
  and carry no `Referer` header at all, so an HTTP-referrer-restricted key rejects them
  outright, and every tip's country flag would silently stop appearing. In Google Cloud
  Console, enable **Street View Static API** (the metadata endpoint lives under it, and it's
  free/unmetered) and **Geocoding API**, then create a *second* key restricted by **IP address**
  to the server's outbound IP. If that IP isn't stable, at minimum restrict the key's **API
  restrictions** to just those two APIs, so a leaked key can't be replayed against anything
  billed elsewhere on the project.
- `SPOT_OBJECT_SIGNING_SECRET` — the URL-signing secret for the Street View Static API. No
  default either: without it, the `/api/spot-object/shot` redirect still produces a URL, but
  an **unsigned** one, which Google refuses once the project requires signed Static/Street
  View requests. Server-side only — it never reaches the browser and must **not** be
  restricted like a key (it isn't one). Get it from Cloud Console → Google Maps Platform →
  APIs & Services → Credentials → "Get a Signing Secret" (see
  https://developers.google.com/maps/documentation/streetview/digital-signature/get-key).

**Which key goes where.** `/api/spot-object/shot` signs its redirect with the **browser** key,
not the server one, even though the call site sits in backend code: the browser itself is what
follows that redirect (an `<img>` on our page loading Google's URL), so the request Google
actually receives carries our own origin as `Referer` — exactly what an HTTP-referrer-restricted
key expects. The server key would fail there the same way it would in `GoogleCountryLookup`,
because that request also carries no `Referer`.

**Local development.** The three values go into the repo root's `.env` — gitignored, already
read by docker compose, and imported by the backend through `spring.config.import` (see
`application.yaml`); `.env.example` carries the empty lines to copy. Nothing else picks them up:
`.run/CoreApplication.run.xml` and `.claude/launch.json` are tracked files, so a key pasted there
would be committed. A git worktree starts without the file — git carries no gitignored file over —
so the backend's launch configuration links the main checkout's one in first, through
`scripts/link-dev-env.sh`.

For a local board you need two more keys in Cloud Console, next to the deployed ones — a key
carries exactly one restriction, and `localhost` is not the production hostname:

- a second **browser** key restricted to HTTP referrers `http://localhost:5173/*` (add the LAN
  address too if you open the dev server from a phone — `pnpm dev --host` prints it);
- a second **server** key. Your outbound IP at home is not worth pinning, so leave the
  application restriction at *None* and rely on the API restrictions (Street View Static,
  Geocoding) alone. That makes it a key worth deleting once you are done with it.

**Open the dev server at the LAN address, not `localhost`.** Google's panorama tiles come from
`lh3.googleusercontent.com`, which carries no key and no quota of ours — and it answers **429 to
any request whose `Referer` is `localhost`**, on every port. Street View then shows the
navigation arrows over a black screen. Measured against two panoramas: `http://localhost:5173/`
and `http://localhost:8080/` are throttled, while `http://127.0.0.1:5173/`, the LAN address, a
real domain and a request with no `Referer` at all are all served normally. `pnpm dev --host`
prints the LAN address; keep it in the browser key's referrer list and use that one.

The **signing secret is not a key and there is only one per Cloud project** — the same value
serves local dev and production, so there is nothing extra to create. Without it the redirect
still resolves, but unsigned, and Google refuses it as soon as the project requires signatures.

**Rotating any of these:** generate the replacement in Cloud Console, put it in `.env.<target>`
on the server, then `./update.sh <target>` to restart `core` with it. Only delete the old
key/secret in Cloud Console after that restart confirms the new one works — there is no overlap
window otherwise.
