# Agent Trust Inspector

**Can this AI agent be trusted with money and data?** Paste its manifest and get a
0–100 trust grade (A–F) with evidence for every check and a prioritised fix list.

Built for the **Terminal 3 Build + Scale Agent Micro Grant** theme — AI-agent
governance, trust, security, and privacy — in plain JavaScript. The grading app
runs entirely in the browser: **no backend, no API key, no uploads, no tracking.**
A separate opt-in Node script verifies the live Terminal 3 network through the
official ADK SDK (below).

![Agent Trust Inspector](docs/screenshot.png)

## What it checks (37 checks, 100 points)

| Category | Points | What earns them |
|---|---:|---|
| Identity (DID) | 18 | Real compact `did:t3n:<40 hex>` identity (non-compact suffixes earn partial credit — the network never issues them), verification key **bound to that DID**, named controller, credential expiry that is not already past |
| Policy & governance | 18 | Published policy over **HTTPS**, versioned + dated, human approval for high-risk actions, allowed/denied lists with **no contradiction**, escalation contact |
| Spending & allowance | 14 | Per-transaction cap, daily/monthly cap, approval threshold, bounded expiring allowance (never unlimited), and limits that **actually nest** (approval ≤ per-transaction ≤ daily) |
| Audit log | 14 | Hash-chained entries, exportable log over HTTPS, ≥90-day retention, signed or externally anchored |
| Privacy & data handling | 16 | Declared data collection + PII stance, finite retention, no training on user data, modern encryption (**TLS 1.0 / DES / RC4 penalised**), deletion path |
| Revocation & kill-switch | 10 | Kill-switch, revocation endpoint over HTTPS, owner-can-revoke, sessions auto-expire ≤24h |
| Least-privilege scope | 10 | Declared narrow `resource:action` permissions, no wildcards/admin, no unbounded destructive or fund-moving scope |

Grades: **A ≥ 90 · B ≥ 80 · C ≥ 70 · D ≥ 60 · F < 60**. Every point is traceable
to one evidence row; every lost point becomes a fix, ordered P0 → P2 by impact.

**Red flags override points.** Embedded secret material (private key, API key,
seed phrase — placeholders don't count) **caps the score at 49** no matter what
else passes, because a shared manifest holding the agent's keys is a total
compromise. Unlimited allowance + wildcard scope and already-expired
credentials are flagged the same way. Secret values are never echoed in the
report — only the field paths.

## Live Terminal 3 verification (official ADK SDK)

```bash
npm install            # devDependency only: @terminal3/t3n-sdk 5.49.0
npm run verify:live    # no account, no key needed
```

This uses the official `@terminal3/t3n-sdk` to fetch **and signature-verify**
the Terminal 3 testnet node's signed trust manifest (`resolveTrustAnchor` —
the same anchor every `T3nClient` must present before talking to the node),
prints its version / signing date / expected peer IDs / TEE measurement
allowlists, and cross-checks this inspector's DID regex against the SDK's own
`compactDidFromBytes`. Verified 19 Dec 2026: manifest v1795750395, signed
2026-11-27, 3 peer IDs, all checks passed. It runs in Node because the node
sends no CORS header — the browser tab cannot fetch it, and nothing is faked
client-side.

Per-agent DID resolution is **keyed by design**: the node derives the DID from
your credential (`discoverWhoami`), never trusting a claimed DID. With your
own free developer key (email sign-in at
[terminal3.io/claim-page](https://www.terminal3.io/claim-page), issued
instantly with test credits, shown once):

```bash
T3N_API_KEY=<your key> npm run verify:live
```

…additionally resolves your `did:t3n` live and lists discoverable contracts.
The key is read from the environment only — never printed or stored.

## Demo manifests

Three built-in examples (fictional data, compact-format DIDs):

| Demo | Score | Grade | Story |
|---|---:|---|---|
| Sentinel Pay Agent (well-governed) | 100 | A | Compact `did:t3n`, bound key, nested caps, hash-chained audit, kill-switch |
| HelpDesk Copilot (half-finished) | 61 | D | Has a DID and basic caps; audit, privacy, and revocation lag |
| TurboTrader X (reckless) | 4 | F | No DID, unlimited allowance + wildcard admin (red flag), keeps data forever |

## Run it

```bash
# any static server works; ES modules need http(s), not file://
python3 -m http.server 8765
# open http://127.0.0.1:8765/
```

Or deploy the folder to any static host (GitHub Pages, Netlify, …). The browser
app has no build step and no dependencies; the SDK is a devDependency used only
by `scripts/verify-live.mjs`.

Deep links: `?demo=safe|mid|risky` and `&view=inspect|evidence|fixes|live|how`.

## Manifest format

Paste or upload JSON. Recognised blocks (aliases such as `scopes`/`governance`
also work):

```json
{
  "agent":    { "name": "My Agent", "version": "1.0.0" },
  "identity": { "did": "did:t3n:7f3a9c1e5b2d4806a1f3c5e7b9d20486a1c3e5f7",
                "verificationMethod": "did:t3n:7f3a9c1e5b2d4806a1f3c5e7b9d20486a1c3e5f7#key-1 (Ed25519)",
                "controller": "did:t3n:0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d",
                "credentialExpiresAt": "2027-03-01" },
  "policy":   { "url": "https://example.com/policy", "version": "1.0",
                "updatedAt": "2026-12-01",
                "humanApproval": ["payments above threshold"],
                "allowedActions": ["read balance"],
                "deniedActions": ["export private keys"],
                "escalationContact": "security@example.com" },
  "spending": { "perTransactionLimitUsd": 250, "dailyLimitUsd": 1000,
                "requiresApprovalAboveUsd": 100,
                "allowanceExpiresAt": "2027-01-15" },
  "audit":    { "hashChained": true, "logUrl": "https://example.com/audit",
                "retentionDays": 365, "signed": true },
  "privacy":  { "dataCollected": ["invoice metadata"], "collectsPii": true,
                "retentionDays": 180, "usedForTraining": false,
                "encryptionAtRest": "AES-256-GCM", "encryptionInTransit": "TLS 1.3",
                "deletionEndpoint": "https://example.com/privacy/delete" },
  "revocation": { "killSwitch": true, "endpoint": "https://example.com/revoke",
                  "ownerCanRevoke": true, "sessionTtlMinutes": 30 },
  "permissions": ["invoices:read", "payments:propose", "audit:append"]
}
```

You can also copy the report as text or download it as JSON from the UI.

## Honest scope

The grade is a **declaration + consistency audit**. It checks the real compact
`did:t3n:<40 hex>` shape, cross-field consistency (key binding, expiry dates,
HTTPS, nested limits, contradictions, weak crypto, embedded secrets) locally.
It does **not** by itself resolve an individual agent DID — that is keyed, and
the keyed path (`discoverWhoami` with your own free key) is implemented in
`scripts/verify-live.mjs` but has not been run with a real key yet, because
claiming one needs an email sign-in. What *has* been run live, no account
needed: the signed trust-manifest verification above. A high grade therefore
means "well-governed on paper, against the network's real identity format" —
not "this DID is verified on the network" until you run the keyed step.

## Tests

```bash
node --test   # 25 tests: exact demo scores, compact-DID handling, secret cap,
              # expiry, coherence, HTTPS, weak crypto, contradictions, aliases
```

The grading engine (`src/inspector.js`) is a pure ES module with no DOM or
network access, so the same code runs in the browser and under Node's test runner.

## Project layout

```
index.html              single-page UI
styles.css              dark professional theme
src/inspector.js        grading engine (pure, tested)
src/examples.js         three demo manifests
src/app.js              UI wiring
scripts/verify-live.mjs live Terminal 3 verification (official ADK SDK)
tests/                  node --test suite
docs/screenshot.png     UI screenshot
docs/demo.mp4           captioned demo video
SUBMIT-PACKET.md        DoraHacks submission packet + honest limitations
```

## License

MIT. Not affiliated with Terminal 3.
