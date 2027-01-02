# Managed Hosting Gateway Prototype (`experiments/quota-proxy/`)

A pure-Blood (`0.0.30`) reverse proxy, write-once quota ledger, and deployment scripts that run **one private Lovablood app** (from its unchanged `Dockerfile` or compiled binary) behind persistent daily request, egress, timeout, and per-IP rate limits — while refusing direct public access to the app.

> **Status:** Local prototype for [`#139`](https://github.com/adirbenyossef/lovablood/issues/139). Nothing here touches real Google Cloud unless you explicitly run `deploy-gcp.sh` or `setup-budget-killswitch.sh`.

---

## 1. How it works

1. **Private app, closed to direct calls:**
   - On Cloud Run (`deploy-gcp.sh`): `--no-allow-unauthenticated` with an authoritative `set-iam-policy` granting `roles/run.invoker` **only** to the proxy's dedicated Service Account (`PROXY_SA`). Direct public hits to the app's `.run.app` URL return HTTP `403` at Google's edge without waking the container.
   - Locally in Docker (`check-docker.sh`): the exported app runs from its unchanged `Dockerfile` on an isolated bridge network with **no published host port**, reachable only by the proxy container.
2. **Limits enforced before waking the app:**
   - `MAX_REQUESTS_PER_DAY` (default `10,000`) -> HTTP `429` + `Retry-After` (includes `POST /_jobs` when routed through the gateway).
   - `MAX_EGRESS_BYTES_PER_DAY` (default `500 MiB`): every allowed request atomically reserves worst-case reply bytes (`MAX_RESPONSE_BYTES` + header budget + GFE overhead) before forwarding and refunds unused bytes on completion. When remaining budget is smaller than a worst-case reply (`used + in_flight + reserve > max_egress`), the gateway returns **`429` before waking the app** (no near-cap `502`s and zero concurrent overshoot).
   - `RATE_LIMIT_PER_IP_PER_MIN` (default `120`): reads the rightmost IP of the **last** `X-Forwarded-For` header (duplicate-header spoofing resistant), expands/normalizes compressed IPv6 addresses to `/64` (`2001:db8::1` and `2001:db8::2` share one bucket), and caps tracked IPs with a dedicated overflow bucket.
   - `MAX_REQ_BODY_BYTES` (default `1 MiB`) -> HTTP `413` before taking the quota lock.
   - `UPSTREAM_TIMEOUT_S` (default `15 s`) -> HTTP `502` on stalled upstreams. The worker pool scales up to `48` workers (clamped to `http.WorkerPool.max_workers()`), so `30` concurrent hanging requests time out in parallel without stalling ordinary fast requests.
3. **Outbound auth without leaking secrets:** OIDC identity tokens (or static test headers) are fetched from the metadata server, cached until `exp - 60 s` on UTC wall-clock time, and passed to `curl -K -` via stdin (`--max-redirs 0`, `--path-as-is`, `--noproxy '*'`, zero secrets in argv).

---

## 2. Persistent daily counts across restarts and multiple gateways

The gateway uses the same **folder-or-write-once-GCS-bucket** pattern as Lovablood's own `HEART_DIR` / `HEART_BUCKET` (no SQLite, no database server):

| Mode | Env vars | How it persists | Compatible test fake |
|---|---|---|---|
| **Local folder** | `QUOTA_STATE_DIR` | Atomic write-once JSON delta files (`std.sys.Fs.write_atomic`) | Local filesystem |
| **GCS bucket** | `QUOTA_BUCKET`, `QUOTA_GOOGLE`, `QUOTA_GOOGLE_META` | Write-once GCS uploads with `ifGenerationMatch=0`, paginated `nextPageToken` list, OAuth `401` refresh | Lovablood's `tests/fake_bucket.mjs` |
| **Memory** | *(neither set)* | In-memory per-run counters only (resets on restart) | Built-in `--mock-upstream` |

Each flush writes a small immutable object `<QUOTA_PREFIX>-quota-<utc-day>-<ms>-<rand>.json` (`{"v":1,"day_index":...,"delta_requests":...,"delta_egress":...,"delta_blocked":...}`). Because deltas are append-only and summed as a G-Counter:
- Two concurrent gateways (e.g. during a brief Cloud Run `max-instances` spike) write distinct objects with **zero `412` write conflicts**, and pull each other's unseen deltas every `QUOTA_SYNC_INTERVAL_S` (default `5 s`) outside the quota mutex.
- `PROXY_SA` only needs `roles/storage.objectCreator` + `roles/storage.objectViewer` on `QUOTA_BUCKET` — it cannot delete or overwrite past counts. A 2-day GCS lifecycle rule auto-deletes expired days.
- Strict JSON decoding rejects empty `{}` or corrupt files on boot (fail-closed) rather than silently resetting counters to `0`.

### Batching vs. crash-window loss bound

Writing to GCS on every single request can cost more than the Cloud Run requests themselves (see cost table below). Two env vars control the trade-off:
- `QUOTA_FLUSH_EVERY_REQS` (default **`1`** for local `QUOTA_STATE_DIR`, **`10`** for `QUOTA_BUCKET`)
- `QUOTA_FLUSH_EVERY_BYTES` (default **`1,048,576`** = `1 MiB`)

Exact drift bounds verified against `SIGKILL`, `SIGTERM`, and `tests/fake_bucket.mjs`:
- **Strict mode (`QUOTA_FLUSH_EVERY_REQS=1`, default for local folder):** The reservation delta is flushed **before** waking upstream (failing closed with HTTP `503` and rolling back if the store is unreachable), and egress bytes flush on completion. **`0` completed requests are lost on `SIGKILL` or restart.** If the network drops after GCS stores the blob but before HTTP `200` reaches the proxy (`fake_bucket.mjs`'s `loseNext`), the proxy fails closed with `503` without waking upstream and conservatively counts `+1` on reload (never undercounting).
- **Batched GCS mode (`QUOTA_FLUSH_EVERY_REQS=10`, `QUOTA_FLUSH_EVERY_BYTES=1 MiB`, default for `QUOTA_BUCKET`):** Cuts GCS Class A writes `10×`. Failed batch writes retain their exact delta filename and retry idempotently (`ifGenerationMatch=0` returns `412` if the blob was already stored before a dropped ACK, preventing double-counting). Because Blood `0.0.30`'s HTTP server terminates immediately on both `SIGTERM` and `SIGKILL` (verified live), **any restart, scale-to-zero, or crash loses at most `QUOTA_FLUSH_EVERY_REQS - 1` (`9`) requests and `< QUOTA_FLUSH_EVERY_BYTES` (`< 1 MiB`) of unflushed usage per instance.**
- **Multi-instance sync lag (`QUOTA_SYNC_INTERVAL_S=5`):** If Cloud Run briefly runs 2 gateway instances at once, each can serve up to `5 s` of traffic before seeing the other's deltas, temporarily exceeding the daily cap by up to one sync interval of combined traffic before both converge.

---

## 3. Outbound traffic initiated by the app itself

**This inbound gateway neither counts nor blocks outbound traffic that the app initiates itself.**

In Lovablood, an app container can make direct outbound HTTP/HTTPS calls via `starter/heart/curl.blood` (webhooks, transactional email, Stripe API calls, external `call` endpoints), including from the server's internal 20-second `Chores.look_round()` loop in `starter/heart/serve.blood` whenever the container is awake. Those connections leave the app container directly and never pass through `quota-proxy`.

How outbound traffic would be controlled in managed hosting without trusting app code:
- **Cooperative app-side metering is not enough** for untrusted or exported apps, because any code running inside the container can bypass a helper library.
- **Network-level enforcement on Cloud Run:** Attach the private app to Direct VPC egress (`--vpc-egress=all-traffic`) so no packet leaves directly to the internet:
  - For apps that need no external APIs: deny all VPC egress except Private Google Access to `storage.googleapis.com` (for `HEART_BUCKET`).
  - For apps that need outbound HTTPS (email/Stripe/webhooks): route VPC egress through a shared metered HTTP egress proxy / Cloud NAT that enforces per-app egress byte and request caps by source subnet or identity.
  - **Cost trade-off:** Cloud NAT / a shared egress proxy adds fixed platform infrastructure cost (typically ~$30+/mo shared across the hosting project), which is why it belongs at the platform layer rather than per-app.

---

## 4. Data, isolation, Cloud Run reality, and cost model

### Where data lives
- **App data (`HEART_BUCKET` or `HEART_DIR`):** Each stateful Lovablood app stores its own write-once rows, files, and accounts in its own dedicated GCS bucket (`HEART_BUCKET`) or container directory (`HEART_DIR`). `deploy-gcp.sh` intentionally creates **only `QUOTA_BUCKET`** (not `HEART_BUCKET`), so apps deployed by that script remain stateless unless you attach a data bucket.
- **Quota ledger (`QUOTA_BUCKET` or `QUOTA_STATE_DIR`):** Kept strictly separate from app data, with `--public-access-prevention`, `--soft-delete-duration=0`, and a 2-day auto-delete lifecycle rule.
- **User secrets & API keys (`HEART_SECRETS`):** Live only inside the app's own runtime environment, never stored in or read by the gateway.

### How apps are kept apart (isolation)
- **Compute:** One private Cloud Run service per app (`--no-allow-unauthenticated`), isolated in Google's gVisor container sandbox.
- **IAM:** Each app gets its own zero-privilege `APP_SA` (access only to its own `HEART_BUCKET` when configured; zero access to `QUOTA_BUCKET` or other apps). Each gateway gets its own `PROXY_SA` (`roles/run.invoker` on its single private app + `objectCreator`/`objectViewer` on its single `QUOTA_BUCKET`).
- **Browser origin & cookies:** In multi-app managed hosting, each app must be served on its own subdomain under a Public Suffix List (PSL) domain (e.g. `<slug>.apps.lovablood.dev` registered on the PSL) so sibling apps cannot read or plant cookies on each other. The proxy also strips `Domain=` attributes from upstream `Set-Cookie` headers.

### Cloud Run settings & measured memory (`256 MiB` vs `512 MiB`)

Configured per app in `deploy-gcp.sh` (not deployed by local checks):
- **Private app:** `min-instances=0`, `max-instances=1`, `1 vCPU`, `256 MiB`, `--no-cpu-boost`, `15 s` timeout, `concurrency=20`, request-based billing (`--cpu-throttling`).
- **Gateway:** `min-instances=0`, `max-instances=1`, `1 vCPU`, `512 MiB`, `--no-cpu-boost`, `30 s` timeout (`UPSTREAM_TIMEOUT_S=15`), `concurrency=16`, request-based billing (`--cpu-throttling`).

**Measured Peak RSS (`VmHWM`) on real exported `Trip photos` (`examples/photos`, unchanged `starter/` + `Dockerfile`):**

| Workload | `Trip photos` server Peak RSS | `quota-proxy` Peak RSS |
|---|---|---|
| Idle after boot (native / Docker `--memory=256m --cpus=1`) | `5.12 MiB` (`2.61 MiB` in Docker) | ~`5 MiB` (`4.39 MiB` in Docker) |
| 50 photo rows + 10 × 200 KB PNG uploads + list + download + `/_jobs` + `/sitemap.xml` | `23.66 MiB` (`6.86 MiB` steady) | `9.19 MiB` |
| Stress: 500 photo rows + 10 × 200 KB + 1 × 4 MB PNG upload + 10 concurrent `/_data/list` + 5 concurrent 4 MB downloads | `67.98 MiB` | — |
| 30 concurrent hanging `/slow` requests + concurrent fast `/` + 5 MB reply cutoff (48 workers) | — | `6.49 MiB` |

**Takeaway:** **`256 MiB` is comfortably enough** for typical Lovablood apps with hundreds of rows and up to ~4 MB files (`67.98 MiB` peak under concurrent 4 MB stress). Move an app to **`512 MiB`** if it regularly handles multiple concurrent `10 MB` (`MAX_FILE`) uploads or very large in-memory tables.

### Defense-in-depth spending layers (what each stops, and how late)

**No combination of these layers guarantees that a surprise bill is impossible.** Each layer closes a different gap at a different latency:

| Layer | What it stops | Delay | What it does NOT stop |
|---|---|---|---|
| **1. `quota-proxy` daily req/egress/rate limits** | Stops private app wake-ups, compute, and app egress past daily limits (survives restarts + multi-gateway sync) | Instant (sub-ms per instance; `<= 5 s` sync across spike instances) | Public proxy Cloud Run request/logging fees under raw DDoS (needs edge WAF like Cloudflare/Cloud Armor); app-initiated outbound `heart.curl` traffic; unflushed batch loss (`<= 9 reqs` / `< 1 MiB`) |
| **2. Cloud Run `max-instances=1`, timeout, CPU/RAM** | Caps worst-case compute burn rate per app | Instant per revision | Google documents that `max-instances` can be **briefly exceeded** during traffic spikes; does not cap cumulative monthly egress or logs |
| **3. GCP Billing Budget + Pub/Sub billing-unlink** (`setup-budget-killswitch.sh`, `--credit-types-treatment=exclude-all-credits`) | Alerts on gross spend (counting promotional credits) and optionally unlinks billing for the entire project via a Cloud Run Function | **15 min to several hours** (especially first alert) | Overage incurred before the alert fires is still billed; unlinking billing shuts down the whole project |
| **4. Google Cloud Spend Caps** (budget spend-cap action) | Simpler than building/maintaining a custom Pub/Sub unlink function: Google pauses Cloud Run project-wide when the budget is crossed | **Not instant** (same billing reporting lag) | Overage before Cloud Run pauses is **still billed**; pauses Cloud Run for the entire project, not one misbehaving app |

### Monthly cost model for 1 hosted app (explicit assumptions)

Based on `us-central1` Tier 1 Cloud Run & GCS Standard list prices (marginal cost when GCP Free Tier is already shared across multiple apps; a single low-traffic app on a fresh account largely stays inside Free Tier):
- Cloud Run: `$0.40 / 1M` requests, `$0.000024 / vCPU-sec`, `$0.0000025 / GiB-sec`, `$0.12 / GiB` North America internet egress (past 1 GiB free).
- GCS Standard: `$0.005 / 1,000` Class A ops (uploads/lists), `$0.0004 / 1,000` Class B ops (reads), `$0.02 / GiB-month` storage.
- Cloud Logging: `$0.50 / GiB` past 50 GiB/mo free tier; Artifact Registry: `$0.10 / GiB-month`.

| Component | Typical small app (`1k req/day`, `50 MiB/day`, 50 ms CPU/req) | Full-cap app (`10k req/day`, `500 MiB/day`, 200 ms CPU/req) | Notes |
|---|---|---|---|
| Cloud Run requests (proxy + app) | ~$0.02 / mo (`60k` total) | ~$0.24 / mo (`600k` total) | 2 services per forwarded request |
| Cloud Run vCPU + RAM (request-billed) | ~$0.08 / mo | ~$3.00 / mo | 1 vCPU + 256/512 MiB; falls sharply if requests average 50 ms (~$0.75/mo) |
| Internet egress | ~$0.18 / mo (`1.5 GiB`) | ~$1.80 / mo (`15 GiB`) | Dominates typical static/photo apps |
| GCS quota ledger (batched `every=10`) | ~$0.02 / mo (`3k` puts) | ~$0.15 / mo (`30k` puts + periodic lists) | At `every=1` (2 puts/req), full-cap writes would jump to **~$3.00/mo** — more than egress! |
| Artifact Registry + Cloud Logging | ~$0.05–$0.15 / mo | ~$0.15–$0.50 / mo | **Trap:** unmitigated `429` floods can blow up Cloud Logging before compute |
| **Estimated marginal total / app** | **~$0.35–$0.45 / mo** | **~$3.10–$5.70 / mo** | Excludes fixed shared VPC NAT / WAF if added |

---

## 5. Reproducible local checks (zero GCP account, zero Python)

### Fast self-contained suite (no Docker required)

```sh
./experiments/quota-proxy/check.sh
```

Runs `blood check --all-errors`, `blood lint` (`0` findings), `10/10` `--release` unit tests, builds `dist/quota-proxy`, and runs 8 live loopback E2E stages proving:
1. Direct access to the private upstream without proxy auth returns **`403`** (`0` upstream hits).
2. Daily request cap (including `POST /_jobs` and a 25-way concurrent burst), `413` body limit, `/_quota` auth, and `Authorization` stripping.
3. **`30` concurrent hanging `/slow` requests** cut off with `502` in `2 s` while an ordinary `/` request finishes in **`< 1 s`**.
4. `20`-way concurrent egress burst + near-cap sequential request refused with **`429` before waking upstream (`0x502`, zero overshoot)**.
5. **`SIGKILL` + restart survival** on local write-once folder ledger (`QUOTA_STATE_DIR`).
6. **Two concurrent gateways sharing one write-once GCS bucket** (`--mock-gcs` mirroring `tests/fake_bucket.mjs`: `ifGenerationMatch=0`, 2-item paginated list) + fresh 3rd gateway paginated reload after restart.
7. Lovablood HTTP compatibility (`304`, `303 Location` rewrite, multi `Set-Cookie` with `Domain=` stripped, duplicate `X-Forwarded-For`, compressed IPv6 `/64` rate-limit grouping).

### Real exported app from its unchanged `Dockerfile` (optional Docker check)

```sh
./experiments/quota-proxy/check-docker.sh /path/to/exported-lovablood-app
```

Builds the exported app from its **unchanged `Dockerfile`** (`--memory=256m --cpus=1`, zero published host ports) and `experiments/quota-proxy/Dockerfile` on an isolated Docker network, verifies real HTML + `/app.wasm` + `POST /_jobs`, hard-kills (`SIGKILL`) and restarts the proxy container on the same `/state` volume, verifies counts survived and `429` fires at the exact cap, and prints `docker stats` memory usage.

---

## 6. Known limits & MCP integration note

- **All visitors share one IP inside the app on Cloud Run (Lovablood's own part):** Cloud Run's front door appends the proxy's IP as the last entry of `X-Forwarded-For`. `starter/server/main.blood` reads that last entry for its sign-up (10) and sign-in (50 / 15 min) limits, so all visitors share one bucket until app-side trusted-proxy support is added.
- **Live-list polling traffic:** A Lovablood page with a live list polls every 3 s while active and every 30 s while idle (~2,900 requests/day per visible idle tab), so four open idle tabs will exhaust the default `10,000`-request limit.
- **`4 MiB` response / `1 MiB` body defaults vs. `10 MB` app files:** Lovablood accepts files up to `10 MB` (`MAX_FILE`). Raise `MAX_REQ_BODY_BYTES` and `MAX_RESPONSE_BYTES` to `10485760` if your app serves 10 MB files, keeping in mind that worst-case reservation caps concurrent in-flight slots at `floor(MAX_EGRESS_BYTES_PER_DAY / (MAX_RESPONSE_BYTES + 66 KiB))`.
- **Canonical URLs:** `quota-proxy` forwards `X-Forwarded-Host`, which `starter/server/main.blood` does not yet read when rendering canonical/OG tags.
- **MCP integration sketch (`cli/mcp.blood` + `cli/approvals.blood`):** If managed-hosting quotas are later exposed to external agents via `lovablood mcp`, read-only status (`/_quota`) fits an `Offer { reads: true }` (`readOnlyHint: true`) that fetches counts server-side without ever exposing `ADMIN_TOKEN` to the model, whereas deploying to managed hosting or raising spending limits should create a studio approval via `approvals.request_approval` (safe default `NO`), matching `publish_app` and `app_data` live edits.
