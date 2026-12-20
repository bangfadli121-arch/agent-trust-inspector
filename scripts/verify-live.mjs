// Live Terminal 3 network verification — official ADK SDK, opt-in, Node-only.
//
// What this proves, with no account and no API key:
//   1. The Terminal 3 testnet node is reachable at its official SDK URL.
//   2. Its signed trust manifest fetches AND signature-verifies through the
//      official SDK (resolveTrustAnchor / fetchTrustedManifest) — the same
//      anchor every T3nClient must present before it may talk to the node.
//   3. The compact did:t3n form this inspector grades against
//      (did:t3n:<40 hex>) is exactly what the SDK's compactDidFromBytes
//      produces — cross-checked here against the inspector's own regex.
//
// What needs your own free key (still free, no deposit/referral/X/LinkedIn):
//   Claim a developer key + test credits at https://www.terminal3.io/claim-page
//   (sign in with email; issued instantly, shown once), then run:
//     T3N_API_KEY=<your key> npm run verify:live
//   That additionally resolves YOUR did:t3n live via discoverWhoami (the node
//   derives the DID from the credential — a caller-claimed DID is never
//   trusted) and lists the contracts your credential can discover. The key is
//   read from the environment only, never printed, never written to disk.
//
// Honest limit: without a key this verifies the *network's* identity anchor,
// not any individual agent's DID. There is no unauthenticated per-DID lookup
// in the SDK; per-agent resolution is keyed by design.
//
// Usage: npm install && npm run verify:live [-- --env testnet|production]

import { COMPACT_T3N_DID } from "../src/inspector.js";

const envArg = process.argv.indexOf("--env");
const env = envArg >= 0 ? process.argv[envArg + 1] : "testnet";
if (!["testnet", "sandbox", "production"].includes(env)) {
  console.error(`Unknown --env "${env}". Use testnet, sandbox, or production.`);
  process.exit(2);
}

let sdk;
try {
  sdk = await import("@terminal3/t3n-sdk");
} catch {
  console.error("Missing @terminal3/t3n-sdk. Run: npm install");
  console.error("(It is a devDependency: the browser app itself stays zero-dependency.)");
  process.exit(2);
}

const line = (label, value) => console.log(`  ${label.padEnd(26)} ${value}`);
let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
};

console.log(`Agent Trust Inspector — live Terminal 3 verification (${env})`);
console.log(`SDK: @terminal3/t3n-sdk (official ADK), node ${sdk.NODE_URLS[env]}\n`);

// 1+2. Signed trust manifest: fetch + signature verification via the SDK.
const anchor = await sdk.resolveTrustAnchor(env);
check(Boolean(anchor?.expected_peer_ids?.length),
  "Trust manifest fetched and signature-verified (resolveTrustAnchor)");
line("manifest version", anchor.source?.manifest_version);
line("manifest signed_at", anchor.source?.signed_at);
line("manifest URL", anchor.source?.url);
line("expected peer ids", anchor.expected_peer_ids?.length);
for (const peer of anchor.expected_peer_ids ?? []) line("  peer", peer);
line("RTMR1 allowlist entries", anchor.rtmr1_allowlist?.length ?? 0);
line("RTMR3 allowlist entries", anchor.rtmr3_allowlist?.length ?? 0);
line("SEV-SNP allowlist entries", anchor.sev_snp_measurement_allowlist?.length ?? 0);

// 3. DID shape cross-check against the SDK's own encoder.
const sample = sdk.compactDidFromBytes(new Uint8Array(20).fill(0xab));
check(COMPACT_T3N_DID.test(sample),
  `Inspector DID regex matches SDK compactDidFromBytes output (${sample})`);
check(!COMPACT_T3N_DID.test("did:t3n:my-agent-01"),
  "Inspector rejects non-compact did:t3n suffixes the network never issues");

// 4. Optional keyed live DID resolution with the caller's own free key.
const apiKey = process.env.T3N_API_KEY;
if (apiKey) {
  const baseUrl = sdk.NODE_URLS[env];
  const who = await sdk.discoverWhoami({ baseUrl, apiKey });
  const did = who?.did ?? who?.value ?? JSON.stringify(who);
  check(typeof did === "string" && COMPACT_T3N_DID.test(did),
    "discoverWhoami resolved your did:t3n live from your credential");
  line("your did:t3n", did);
  const contracts = await sdk.discoverListContracts({ baseUrl, apiKey });
  const list = contracts?.contracts ?? contracts?.items ?? [];
  line("discoverable contracts", Array.isArray(list) ? list.length : "(see raw result)");
} else {
  console.log("\nSKIP  Keyed DID resolution (discoverWhoami): no T3N_API_KEY set.");
  console.log("      Free key + test credits: https://www.terminal3.io/claim-page");
  console.log("      (email sign-in, issued instantly, shown once — store it safely)");
  console.log("      Then: T3N_API_KEY=<your key> npm run verify:live");
}

console.log(failures ? `\n${failures} live check(s) FAILED.` : "\nAll live checks passed.");
process.exit(failures ? 1 : 0);
