# Deploying the shared app (Fly.io)

This is the hosted copy of VentureBoys for several owners (REVIEW.md D80). It runs on one small Fly.io machine that sleeps a few minutes after the last browser tab closes and wakes on the next visit (the first page takes a few seconds). The team only works while someone has the app open; asleep, nothing runs and nothing is spent. Data is a SQLite file on a Fly volume. Claude runs on one company key.

The founder does this once. The other owners only need the invite link.

## One-time setup

1. **Install the Fly CLI and sign in.**
   ```sh
   brew install flyctl
   fly auth login
   ```
2. **Create the app.** Fly app names are global, so change `app = "ventureboys"` in `fly.toml` if that name is taken. Change `primary_region` too if you want a region closer to you (`fly platform regions`).
   ```sh
   fly apps create ventureboys
   fly volumes create ventureboys_data --size 1 --region iad
   ```
3. **Set the secrets.** These are kept by Fly, not in the repo or the database.
   ```sh
   fly secrets set ANTHROPIC_API_KEY=sk-ant-...            # the company Claude key
   fly secrets set BRAVE_API_KEY=...                        # web search for the workers
   fly secrets set JOIN_SECRET=$(openssl rand -hex 16)      # the first invite link's secret
   fly secrets list
   ```
   Use a **new** Claude key made only for this app, so you can revoke it without affecting anything else. Then set a monthly spend limit for it in the Anthropic Console (Settings → Limits). That limit is the backstop if anything here goes wrong. The app's own limit is $5 a day: automatic work stops at $3, and the rest is kept for your requests.
4. **Deploy.**
   ```sh
   fly deploy
   ```
5. **Open the invite link** and set up the company: `https://<app>.fly.dev/join/<JOIN_SECRET>`. You'll go through setup as the founder. The link is also printed in `fly logs` each time the server starts.
6. **Invite the others.** In Settings → Owners, copy the invite link and send it. Whoever opens it picks **I'm new**, adds a name and a short profile, and joins with an equal share.

## Automatic deploys from GitHub

Every push to `main` deploys (`.github/workflows/deploy.yml`). It needs one repository secret:

```sh
fly tokens create deploy -x 8760h | gh secret set FLY_API_TOKEN
```

A deploy restarts the server. Work in progress at that moment stops and shows up in Needs you as a question ("Pick it back up / Skip it"). It's never retried silently. Push while the team is idle to avoid that. The same happens if everyone closes the app while a worker is mid-task and the machine goes to sleep.

## A second company

`ventureboys-2` (https://ventureboys-2.fly.dev) is a second, separate copy: its own data, owners, invite link and $5 daily cap, on the same Claude key. It was set up with the same steps, using `-a ventureboys-2` on each `fly` command (the volume is also named `ventureboys_data`). GitHub deploys it too once the `FLY_API_TOKEN_2` repository secret holds a deploy token for it (`fly tokens create deploy -a ventureboys-2 -x 8760h`). Without that secret, its deploy job skips. Its invite link is printed in `fly logs -a ventureboys-2`.

## Day to day

- **Logs:** `fly logs`
- **Status:** `fly status`
- **Change the key:** `fly secrets set ANTHROPIC_API_KEY=...` (this restarts the app)
- **Backups:** Fly snapshots the volume every day and keeps the snapshots for 5 days (`fly volumes snapshots list ventureboys_data`). To keep your own copy: `fly ssh sftp get /data/ventureboys.db`.
- **Someone's link leaked:** Settings → Owners → Make a new link. Old copies stop working. Anyone already signed in stays in.

## What's deliberately simple (MVP)

- Anyone with the invite link can join, or sign in as any owner by picking their name. There are no passwords. Share the link only with people you trust.
- There's no local model on the hosted app. Workers use Light (Claude Haiku 5.5), Standard or Advanced.
- Reset is turned off on the hosted app. Start over (pick a new idea) still works.
- The data starts fresh. Your local app's data stays on your computer.
