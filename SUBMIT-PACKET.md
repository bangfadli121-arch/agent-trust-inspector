# SUBMIT PACKET — Terminal 3 Build + Scale Agent Micro Grant (DoraHacks)

Status: **built, tested, live-verified (network anchor), published, NOT submitted.** Final
submission is fadli's call. Deadline: **24 Dec 2026, 15:59 UTC (22:59 WIB)**.
Pool: US$1,800, top 2 builders.

## What changed in v1.1 (19 Dec 2026)

- **Live Terminal 3 integration, no account needed:** `npm run verify:live`
  uses the official `@terminal3/t3n-sdk` 5.49.0 (devDependency) to fetch and
  **signature-verify the testnet node's signed trust manifest**
  (`resolveTrustAnchor`), printing manifest version, signing date, expected
  peer IDs, and TEE measurement allowlists. Run live 19 Dec 2026: manifest
  v1795750395, signed 2026-11-27, 3 peers, all checks passed.
- **Real DID format:** the SDK's `compactDidFromBytes` proves a live
  `did:t3n` is `did:t3n:<40 hex>`. The inspector now gives full identity
  points only to that shape; invented suffixes like `did:t3n:my-agent-01`
  earn partial credit with an explanation. Demo manifests use compact DIDs,
  and `verify:live` cross-checks the inspector regex against the SDK encoder.
- **37 checks (was 30), same 100 points:** key-to-DID binding, credential
  not-already-expired, HTTPS for policy/audit/revocation endpoints,
  allowed-vs-denied contradiction, spending-limit coherence
  (approval ≤ per-transaction ≤ daily), weak-crypto penalties
  (TLS 1.0 / DES / RC4), session TTL ≤24h.
- **Red-flag score cap:** embedded secret material (private key / API key /
  seed phrase; placeholders excluded) caps the score at 49 and becomes the
  first P0 fix. Secret values are never echoed in reports.
- **Keyed DID resolution implemented:** with `T3N_API_KEY` set,
  `verify:live` resolves your `did:t3n` via `discoverWhoami` and lists
  discoverable contracts. Not yet run with a real key — claiming one needs
  an email sign-in at terminal3.io/claim-page (free, instant, shown once).
- Tests 15 → **25/25 passing**. Demo scores unchanged: 100/A, 61/D, 4/F.
  New screenshot + demo video.

## Title (paste-ready)

Agent Trust Inspector — a 0–100 trust grade for AI agents, from their manifest

## Short description (paste-ready)

Can this AI agent be trusted with money and data? Agent Trust Inspector grades an
agent's governance, trust, security, and privacy declarations from its JSON
manifest and returns a 0–100 score (grade A–F) with evidence for every check and
a prioritised fix list.

It runs 37 checks across seven categories: Terminal 3 identity (real compact
`did:t3n:<40 hex>` format, verification key bound to the DID, controller,
credential expiry that is not already past), policy & governance (published
HTTPS policy, versioned, human approval for high-risk actions, allowed/denied
lists with no contradiction), spending & allowance (per-transaction and daily
caps, approval threshold, bounded expiring allowance — never unlimited — and
limits that actually nest), audit log (hash-chained, signed, exportable over
HTTPS, ≥90-day retention), privacy & data handling (declared collection, finite
retention, no training on user data, modern encryption with TLS 1.0/DES/RC4
penalised, deletion path), revocation & kill-switch, and least-privilege scope
(no wildcards, no unbounded destructive or fund-moving permissions). Embedded
secret material caps the score at 49 regardless of everything else.

The grader runs in the browser — nothing uploaded — so a reviewer can paste a
manifest (or load one of three demos: a well-governed agent scoring 100/A, a
half-finished one at 61/D, and a reckless one at 4/F) and see exactly which
controls are present, which are missing, and what to fix first (P0 → P2, with
the points each fix earns back). Reports can be copied as text or downloaded
as JSON.

It also verifies the live Terminal 3 network: `npm run verify:live` uses the
official `@terminal3/t3n-sdk` to fetch and signature-verify the testnet node's
signed trust manifest (the anchor every T3nClient must present), and
cross-checks the inspector's DID format against the SDK's own encoder. With
your own free developer key it additionally resolves your `did:t3n` live via
`discoverWhoami`.

## Honest limitation (do not overclaim)

- The **grade** is a declaration + consistency audit. It checks the real
  compact `did:t3n` shape and cross-field consistency locally; it does not by
  itself prove a given DID exists on the network.
- **Live-verified without an account:** the signed trust manifest of the
  testnet node, via the official SDK (see above). The node sends no CORS
  header, so this runs in Node, not in the browser tab.
- **Implemented but not yet run with a real key:** per-DID resolution via
  `discoverWhoami`. It needs a free developer key from
  terminal3.io/claim-page (email sign-in, instant, shown once). No deposit,
  referral, X, or LinkedIn involved — just an email sign-in fadli has not
  done yet. Until then, do not claim "DIDs resolved live"; claim "network
  trust anchor verified live; keyed DID resolution ready to run".
- A high grade means "well-governed on paper, against the network's real
  identity format" — not "verified on the network" until the keyed step runs.
- The UI, README, evidence rows, and exported report all state this explicitly.

## Rules checklist

| Requirement | Status |
|---|---|
| Theme: AI-agent governance / trust / security / privacy | Yes — the whole tool grades exactly these four |
| Language: Rust / WASM / JavaScript | JavaScript (plain ES modules; browser app zero-dependency, official SDK as devDependency for the live script) |
| Terminal 3 integration | Live trust-manifest verification via official ADK SDK, run 19 Dec 2026; keyed `discoverWhoami` implemented, awaiting free key |
| Code repository link | https://github.com/bangfadli121-arch/agent-trust-inspector |
| Demo video | https://bangfadli121-arch.github.io/agent-trust-inspector/docs/demo.mp4 |
| Screenshot | https://bangfadli121-arch.github.io/agent-trust-inspector/docs/screenshot.png |
| Free to build/run; no deposit, referral, X, or LinkedIn needed | Yes — static site + free testnet; optional free key is email sign-in only |
| Working demo | https://bangfadli121-arch.github.io/agent-trust-inspector/ — three one-click demo manifests included |
| Tests | `node --test` — 25/25 passing |
| Submitted before 24 Dec 2026 15:59 UTC | NOT YET — fadli submits |

## Verified demo results

| Demo manifest | Score | Grade | Checks |
|---|---:|---|---|
| Sentinel Pay Agent (well-governed) | 100 | A | 37 pass / 0 partial / 0 fail |
| HelpDesk Copilot (half-finished) | 61 | D | 20 pass / 3 partial / 14 fail |
| TurboTrader X (reckless) | 4 | F | 1 pass / 1 partial / 35 fail + red flag |

All demo data is fictional (example.com URLs, invented compact-format DIDs).

## How it differs from a plain SDK demo

Other entries wire an agent to Terminal 3 identity. This one answers the
reviewer's question *before* integration: given any agent's declared identity,
policy, limits, audit, privacy, revocation, and scope, how trustworthy is it —
and what exactly must change? It grades against the network's real DID format,
caps scores for leaked secrets, and verifies the live network trust anchor
through the official SDK. A team can grade its manifest here first, fix the
P0s, then integrate `did:t3n` for real and re-run the keyed verification.

## Pre-submit steps for fadli (in order)

1. (Optional, strengthens it a lot) Claim the free key at
   terminal3.io/claim-page with your email, save it somewhere safe (shown
   once — never paste it in chat), and tell wowo "key udah" so the keyed
   `discoverWhoami` run can be done from your machine/session and the packet
   updated to "DID resolved live".
2. DONE 20 Dec 2026: public repo https://github.com/bangfadli121-arch/agent-trust-inspector
3. DONE: GitHub Pages live demo https://bangfadli121-arch.github.io/agent-trust-inspector/
4. DONE: video hosted https://bangfadli121-arch.github.io/agent-trust-inspector/docs/demo.mp4
5. On DoraHacks, paste the title + description above, add repo link, demo/video
   link, and screenshot; keep the honest-limitation wording.
6. Submit only after fadli acc final version, before **24 Dec 2026 22:59 WIB** and screenshot the confirmation.
