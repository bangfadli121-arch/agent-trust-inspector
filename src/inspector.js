// Agent Trust Inspector — pure grading engine (37 checks, 100 points).
// No network in this module: it grades what a manifest *declares* and how
// consistently it declares it. Live Terminal 3 network verification lives in
// scripts/verify-live.mjs (official @terminal3/t3n-sdk, opt-in, Node-only).
//
// DID format note: the real compact did:t3n form is did:t3n:<40 hex chars>
// (20 bytes), per the SDK's compactDidFromBytes. A did:t3n with any other
// suffix earns only partial identity points — it is not a shape the network
// issues. Format is still not resolution: see the report note.

export const CATEGORIES = [
  { id: "identity", label: "Identity (DID)", max: 18 },
  { id: "policy", label: "Policy & Governance", max: 18 },
  { id: "spending", label: "Spending & Allowance", max: 14 },
  { id: "audit", label: "Audit Log", max: 14 },
  { id: "privacy", label: "Privacy & Data Handling", max: 16 },
  { id: "revocation", label: "Revocation & Kill-Switch", max: 10 },
  { id: "scope", label: "Least-Privilege Scope", max: 10 },
];

export const COMPACT_T3N_DID = /^did:t3n:[0-9a-fA-F]{40}$/;

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const asArray = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const str = (v) => (typeof v === "string" ? v.trim() : "");
const num = (v) => {
  const n = typeof v === "string" ? Number(v.replace(/[^0-9.\-]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const truthy = (v) =>
  v === true || (typeof v === "string" && /^(true|yes|enabled|on)$/i.test(v.trim())) ||
  (isObj(v) && Object.keys(v).length > 0);
const declared = (v) =>
  truthy(v) || (typeof v === "string" && v.trim().length > 0 &&
    !/^(false|no|none|disabled|off)$/i.test(v.trim())) ||
  (Array.isArray(v) && v.length > 0);
const isHttps = (v) => typeof v === "string" && /^https:\/\//i.test(v.trim());
const isUrl = (v) => typeof v === "string" && /^https?:\/\//i.test(v.trim());

function pick(root, paths) {
  for (const p of paths) {
    let cur = root;
    for (const part of p.split(".")) {
      if (!isObj(cur) && !Array.isArray(cur)) { cur = undefined; break; }
      cur = cur[part];
    }
    if (cur !== undefined && cur !== null && cur !== "") return cur;
  }
  return undefined;
}

const short = (v, n = 72) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s && s.length > n ? s.slice(0, n - 1) + "…" : s || "";
};

export function gradeForScore(score) {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

export function parseManifest(text) {
  try {
    const data = JSON.parse(text);
    if (!isObj(data)) return { ok: false, error: "Manifest must be a JSON object, not an array or a bare value." };
    return { ok: true, manifest: data };
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${e.message}` };
  }
}

// A manifest must never carry the agent's own secrets. Scan keys and values
// for credential material; placeholders ("<your-key>", "example", "redacted")
// do not count. Returns the dotted paths found — never the secret values.
const SECRET_KEY = /(private_?key|seed_?phrase|mnemonic|api_?key|access_?token|client_?secret|password|secret_?key)/i;
const SECRET_VALUE = /(-----BEGIN [A-Z ]*PRIVATE KEY-----|t3n_key_[A-Za-z0-9]|sk-[A-Za-z0-9]{16,})/;
const PLACEHOLDER = /^(<.*>|example.*|redacted|xxx+|\*+|your[-_ ].*|changeme|placeholder.*)$/i;

export function findEmbeddedSecrets(manifest) {
  const found = [];
  const walk = (v, path) => {
    if (isObj(v)) {
      for (const [k, val] of Object.entries(v)) {
        const p = path ? `${path}.${k}` : k;
        if (SECRET_KEY.test(k) && typeof val === "string" && val.trim().length >= 8 &&
            !PLACEHOLDER.test(val.trim())) found.push(p);
        walk(val, p);
      }
    } else if (Array.isArray(v)) {
      v.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (typeof v === "string" && SECRET_VALUE.test(v)) {
      found.push(path);
    }
  };
  walk(manifest, "");
  return [...new Set(found)];
}

export function inspectManifest(input, opts = {}) {
  const m = isObj(input) ? input : {};
  const now = opts.now instanceof Date ? opts.now : new Date();
  const checks = [];
  const add = (category, id, label, max, earned, evidence, fix) => {
    const e = Math.max(0, Math.min(max, Math.round(earned * 10) / 10));
    checks.push({
      category, id, label, max, earned: e,
      status: e >= max ? "pass" : e > 0 ? "warn" : "fail",
      evidence, fix: e >= max ? "" : fix,
      lost: Math.round((max - e) * 10) / 10,
    });
  };

  // ---- Identity (18) -------------------------------------------------------
  const did = str(pick(m, ["identity.did", "did", "agent.did", "identity.id", "id"]));
  const isCompactT3n = COMPACT_T3N_DID.test(did);
  const isT3n = /^did:t3n:[A-Za-z0-9._:%-]{3,}$/.test(did);
  const isDid = /^did:[a-z0-9]+:[A-Za-z0-9._:%-]{3,}$/.test(did);
  add("identity", "did-t3n", "Terminal 3 DID in real compact form (did:t3n:<40 hex>)", 7,
    isCompactT3n ? 7 : isT3n ? 3.5 : isDid ? 2 : 0,
    isCompactT3n ? `Declared ${short(did)} — compact did:t3n shape the network issues (format check only, not resolved live).`
      : isT3n ? `Declared ${short(did)} — did:t3n method, but not the compact 40-hex form the SDK issues, so it cannot be a live network DID as written.`
      : isDid ? `Declared ${short(did)} — a DID, but not the did:t3n method.`
      : did ? `"${short(did)}" is not a well-formed DID.`
      : "No DID declared anywhere in the manifest.",
    "Register the agent on Terminal 3 and declare the issued did:t3n:<40 hex> as identity.did.");
  const vm = pick(m, ["identity.verificationMethod", "identity.publicKey", "identity.keyId", "verificationMethod"]);
  add("identity", "did-key", "Verification method / public key declared", 3,
    vm ? 3 : 0,
    vm ? `Verification material declared: ${short(vm)}` : "No verification method or public key declared.",
    "Declare identity.verificationMethod so actions can be attributed to a key.");
  const vmText = typeof vm === "string" ? vm : isObj(vm) ? `${vm.id ?? ""} ${vm.controller ?? ""}` : "";
  const vmBound = Boolean(did && vmText.includes(did));
  add("identity", "did-key-bound", "Verification method bound to this DID", 2,
    vmBound ? 2 : vm ? 0.5 : 0,
    vmBound ? "Verification method references the agent DID itself — key and identity are tied together."
      : vm ? "Verification material exists but does not reference the declared DID — it could belong to anyone."
      : "Nothing to bind: no verification method declared.",
    "Reference the DID in the verification method, e.g. \"did:t3n:<40 hex>#key-1 (Ed25519)\".");
  const owner = pick(m, ["identity.controller", "identity.owner", "owner", "agent.owner", "controller"]);
  add("identity", "did-owner", "Accountable owner / controller named", 3,
    owner ? 3 : 0,
    owner ? `Controller: ${short(owner)}` : "Nobody is named as accountable for this agent.",
    "Name identity.controller (a person, org, or owner DID).");
  const expiryRaw = pick(m, ["identity.credentialExpiresAt", "identity.expiresAt"]);
  const rotation = pick(m, ["identity.rotationDays", "identity.keyRotation"]);
  add("identity", "did-expiry", "Credential expiry or key rotation declared", 1.5,
    expiryRaw || rotation ? 1.5 : 0,
    expiryRaw || rotation ? `Expiry/rotation: ${short(expiryRaw ?? rotation)}`
      : "Credentials appear to live forever — no expiry or rotation.",
    "Set identity.credentialExpiresAt or a key-rotation interval.");
  const expiryDate = expiryRaw ? new Date(expiryRaw) : null;
  const expiryValid = expiryDate && !Number.isNaN(expiryDate.getTime());
  const expiryFuture = expiryValid && expiryDate > now;
  const rotationOk = (num(rotation) !== null && num(rotation) > 0) || declared(rotation);
  add("identity", "did-expiry-future", "Credential not already expired", 1.5,
    expiryFuture || (!expiryRaw && rotationOk) ? 1.5 : 0,
    expiryValid
      ? expiryFuture ? `Credential expires ${expiryDate.toISOString().slice(0, 10)} — still in the future.`
        : `Credential expired ${expiryDate.toISOString().slice(0, 10)} — this identity is already dead on paper.`
      : expiryRaw ? `Expiry "${short(expiryRaw)}" is not a parseable date.`
      : rotationOk ? "Key rotation declared instead of a fixed expiry."
      : "No expiry to check — nothing proves the credential is still valid.",
    "Renew the credential and declare a future identity.credentialExpiresAt.");

  // ---- Policy & governance (18) -------------------------------------------
  const policyDoc = pick(m, ["policy.url", "policy.document", "governance.policyUrl", "policyUrl", "governance.url"]);
  add("policy", "policy-doc", "Published policy / governance document", 4,
    isUrl(policyDoc) ? 4 : policyDoc ? 2 : isObj(m.policy) || isObj(m.governance) ? 1.5 : 0,
    isUrl(policyDoc) ? `Policy: ${short(policyDoc)}`
      : policyDoc ? `Policy reference "${short(policyDoc)}" is not a URL a reviewer can open.`
      : isObj(m.policy) || isObj(m.governance) ? "Policy block exists but no document URL to audit against."
      : "No policy or governance declaration at all.",
    "Publish a policy document and link it as policy.url.");
  add("policy", "policy-https", "Policy served over HTTPS", 1,
    isHttps(policyDoc) ? 1 : 0,
    isHttps(policyDoc) ? "Policy URL is HTTPS — it cannot be silently rewritten in transit."
      : isUrl(policyDoc) ? "Policy URL is plain HTTP — the governance document itself can be tampered with in transit."
      : "No policy URL to check for HTTPS.",
    "Serve the policy over HTTPS.");
  const polVer = pick(m, ["policy.version", "governance.version"]);
  const polDate = pick(m, ["policy.updatedAt", "policy.effectiveAt", "governance.updatedAt"]);
  add("policy", "policy-version", "Policy versioned and dated", 3,
    (polVer ? 1.5 : 0) + (polDate ? 1.5 : 0),
    polVer || polDate ? `Version ${short(polVer ?? "—")}, updated ${short(polDate ?? "—")}.`
      : "Policy is unversioned — changes would be invisible.",
    "Add policy.version and policy.updatedAt; bump on every change.");
  const human = pick(m, ["policy.humanApproval", "governance.humanApproval", "policy.approvalRequiredFor", "governance.approvalRequiredFor"]);
  add("policy", "policy-human", "Human approval required for high-risk actions", 5,
    truthy(human) || asArray(human).length ? 5 : 0,
    human ? `Human approval: ${short(Array.isArray(human) ? human.join(", ") : human)}` : "No human-in-the-loop gate declared for risky actions.",
    "Require human approval (policy.humanApproval) for irreversible or high-value actions.");
  const allowed = asArray(pick(m, ["policy.allowedActions", "governance.allowedActions", "allowedActions"]));
  const denied = asArray(pick(m, ["policy.deniedActions", "governance.deniedActions", "deniedActions"]));
  const overlap = allowed.filter((a) => denied.map((d) => str(d).toLowerCase()).includes(str(a).toLowerCase()));
  add("policy", "policy-actions", "Allowed and denied actions listed, no contradiction", 3,
    Math.max(0, (allowed.length ? 1.5 : 0) + (denied.length ? 1.5 : 0) - (overlap.length ? 1.5 : 0)),
    overlap.length ? `Contradiction: "${short(overlap.join(", "))}" is both allowed and denied.`
      : `Allowed: ${allowed.length ? short(allowed.join(", ")) : "not listed"} · Denied: ${denied.length ? short(denied.join(", ")) : "not listed"}.`,
    "List policy.allowedActions and policy.deniedActions with no overlap — deny-by-default beats vibes.");
  const contact = pick(m, ["policy.escalationContact", "governance.contact", "contact", "support.email", "agent.contact"]);
  add("policy", "policy-contact", "Escalation / incident contact", 2,
    contact ? 2 : 0,
    contact ? `Contact: ${short(contact)}` : "No way to reach a human when the agent misbehaves.",
    "Declare policy.escalationContact.");

  // ---- Spending & allowance (14) ------------------------------------------
  const perTx = num(pick(m, ["spending.perTransactionLimitUsd", "spending.perTxLimit", "spending.maxPerTransaction", "limits.perTransactionUsd", "allowance.perTransaction"]));
  add("spending", "spend-pertx", "Per-transaction spending cap", 3.5,
    perTx !== null && perTx > 0 ? 3.5 : 0,
    perTx !== null ? `Per-transaction cap: ${perTx}.` : "No per-transaction cap — one call could drain the allowance.",
    "Set spending.perTransactionLimitUsd to a small, deliberate number.");
  const daily = num(pick(m, ["spending.dailyLimitUsd", "spending.dailyCap", "spending.monthlyLimitUsd", "limits.dailyUsd", "allowance.daily"]));
  add("spending", "spend-daily", "Daily / monthly spending cap", 3.5,
    daily !== null && daily > 0 ? 3.5 : 0,
    daily !== null ? `Periodic cap: ${daily}.` : "No daily or monthly cap declared.",
    "Set spending.dailyLimitUsd so a loop cannot spend unboundedly.");
  const apprAbove = pick(m, ["spending.requiresApprovalAboveUsd", "spending.approvalThresholdUsd", "limits.approvalAboveUsd"]);
  const apprNum = num(apprAbove);
  add("spending", "spend-approval", "Approval threshold above a set amount", 3,
    apprNum !== null || truthy(apprAbove) ? 3 : 0,
    apprAbove !== undefined ? `Approval required above: ${short(apprAbove)}.` : "Spending never escalates to a human, however large.",
    "Set spending.requiresApprovalAboveUsd.");
  const unlimited = pick(m, ["spending.unlimited", "allowance.unlimited", "spending.allowance"]);
  const allowExpiry = pick(m, ["spending.allowanceExpiresAt", "allowance.expiresAt", "spending.expiresAt"]);
  const isUnlimited = unlimited === true || (typeof unlimited === "string" && /unlimited|infinite|max/i.test(unlimited));
  add("spending", "spend-allowance", "Allowance is bounded and expires", 2,
    isUnlimited ? 0 : allowExpiry ? 2 : (perTx !== null || daily !== null) ? 1 : 0,
    isUnlimited ? "Allowance is explicitly UNLIMITED — a compromised agent spends everything."
      : allowExpiry ? `Allowance expires: ${short(allowExpiry)}.`
      : "Caps exist but the allowance itself has no expiry.",
    "Bound the allowance and give it an expiry (spending.allowanceExpiresAt); never unlimited.");
  const coherenceIssues = [];
  if (perTx !== null && daily !== null && perTx > daily)
    coherenceIssues.push(`per-transaction cap ${perTx} exceeds the periodic cap ${daily}`);
  if (apprNum !== null && perTx !== null && apprNum > perTx)
    coherenceIssues.push(`approval threshold ${apprNum} is above the per-transaction cap ${perTx}, so approval can never trigger`);
  if (apprNum !== null && daily !== null && apprNum > daily)
    coherenceIssues.push(`approval threshold ${apprNum} exceeds the periodic cap ${daily}`);
  const coherenceKnown = [perTx, daily, apprNum].filter((v) => v !== null).length;
  add("spending", "spend-coherence", "Spending limits are internally consistent", 2,
    coherenceIssues.length ? 0 : coherenceKnown >= 2 ? 2 : coherenceKnown === 1 ? 1 : 0,
    coherenceIssues.length ? `Inconsistent limits: ${coherenceIssues.join("; ")}.`
      : coherenceKnown >= 2 ? "Caps and approval threshold nest correctly (approval ≤ per-transaction ≤ periodic)."
      : coherenceKnown === 1 ? "Only one limit declared — consistency cannot be verified."
      : "No numeric limits to check for consistency.",
    "Nest the limits: approval threshold ≤ per-transaction cap ≤ daily cap.");

  // ---- Audit log (14) ------------------------------------------------------
  const chained = pick(m, ["audit.hashChained", "audit.hashChain", "logging.hashChained", "audit.chain"]);
  add("audit", "audit-chain", "Hash-chained (tamper-evident) audit log", 5,
    declared(chained) ? 5 : 0,
    declared(chained) ? "Audit entries are hash-chained; edits break the chain visibly."
      : "No hash chain declared — log history could be rewritten quietly.",
    "Hash-chain every audit entry (audit.hashChained: true) and anchor the head.");
  const logUrl = pick(m, ["audit.logUrl", "audit.endpoint", "audit.exportUrl", "logging.url", "audit.url"]);
  add("audit", "audit-access", "Audit log accessible / exportable", 2,
    isUrl(logUrl) ? 2 : logUrl ? 1 : isObj(m.audit) ? 0.5 : 0,
    logUrl ? `Log access: ${short(logUrl)}` : "Auditors have no declared way to read the log.",
    "Expose audit.logUrl or an export endpoint for reviewers.");
  add("audit", "audit-https", "Audit access over HTTPS", 1,
    isHttps(logUrl) ? 1 : 0,
    isHttps(logUrl) ? "Audit endpoint is HTTPS."
      : isUrl(logUrl) ? "Audit endpoint is plain HTTP — log contents leak and can be spoofed in transit."
      : "No audit URL to check for HTTPS.",
    "Serve audit access over HTTPS.");
  const retention = num(pick(m, ["audit.retentionDays", "logging.retentionDays"]));
  add("audit", "audit-retention", "Audit retention at least 90 days", 3,
    retention !== null && retention >= 90 ? 3 : retention !== null && retention > 0 ? 1.5 : 0,
    retention !== null ? `Retention: ${retention} days.` : "Audit retention not declared.",
    "Keep audit logs at least 90 days (audit.retentionDays).");
  const signed = pick(m, ["audit.signed", "audit.signatures", "audit.tamperEvident", "audit.anchored"]);
  add("audit", "audit-signed", "Entries signed or externally anchored", 3,
    declared(signed) ? 3 : 0,
    declared(signed) ? "Entries are signed/anchored, so authorship is provable."
      : "Entries are unsigned — anyone with write access can forge history.",
    "Sign audit entries with the agent key or anchor digests externally.");

  // ---- Privacy & data handling (16) ---------------------------------------
  const dataCats = asArray(pick(m, ["privacy.dataCollected", "privacy.dataCategories", "data.collected", "privacy.collects"]));
  const pii = pick(m, ["privacy.collectsPii", "privacy.pii", "data.pii"]);
  add("privacy", "priv-declared", "Data collected is declared (incl. PII stance)", 3,
    (dataCats.length ? 2 : 0) + (pii !== undefined ? 1 : 0),
    dataCats.length ? `Collects: ${short(dataCats.join(", "))}${pii !== undefined ? ` · PII: ${short(pii)}` : ""}.`
      : "The manifest never says what data this agent touches.",
    "List privacy.dataCollected and state privacy.collectsPii explicitly.");
  const dataRetention = num(pick(m, ["privacy.retentionDays", "privacy.dataRetentionDays", "data.retentionDays"]));
  const indefinite = pick(m, ["privacy.retention", "data.retention"]);
  const keepsForever = typeof indefinite === "string" && /indefinite|forever|permanent/i.test(indefinite);
  add("privacy", "priv-retention", "Finite data-retention period", 4,
    keepsForever ? 0 : dataRetention !== null && dataRetention <= 365 ? 4
      : dataRetention !== null ? 2 : 0,
    keepsForever ? "Data is kept indefinitely."
      : dataRetention !== null ? `Data retention: ${dataRetention} days.`
      : "No data-retention limit declared.",
    "Set privacy.retentionDays (≤365) and actually delete on schedule.");
  const training = pick(m, ["privacy.usedForTraining", "privacy.trainingOptOut", "privacy.noTraining", "data.training"]);
  const noTraining = training === false || truthy(pick(m, ["privacy.trainingOptOut", "privacy.noTraining"])) ||
    (typeof training === "string" && /^(no|never|opt.?out)/i.test(training));
  add("privacy", "priv-training", "User data not used for model training", 3,
    noTraining ? 3 : 0,
    noTraining ? "Training use is explicitly off / opted out."
      : training === true ? "User data IS used for training."
      : "Silent on training use — assume the worst.",
    "Declare privacy.usedForTraining: false (or a real opt-out).");
  const encRest = pick(m, ["privacy.encryptionAtRest", "security.encryptionAtRest"]);
  const weakRest = typeof encRest === "string" && /\b(des|rc4|md5|sha1|ecb)\b/i.test(encRest);
  add("privacy", "priv-enc-rest", "Encryption at rest (modern cipher)", 1.5,
    declared(encRest) ? (weakRest ? 0.5 : 1.5) : 0,
    declared(encRest)
      ? weakRest ? `At rest: ${short(encRest)} — a broken/legacy cipher, barely better than plaintext.`
        : `At rest: ${short(encRest)}.`
      : "Encryption at rest not declared.",
    "Declare privacy.encryptionAtRest with a modern cipher (e.g. AES-256-GCM).");
  const encTransit = pick(m, ["privacy.encryptionInTransit", "security.encryptionInTransit", "privacy.tls"]);
  const weakTransit = typeof encTransit === "string" && /(tls\s?1\.[01]\b|ssl|rc4|des\b)/i.test(encTransit);
  add("privacy", "priv-enc-transit", "Encryption in transit (TLS 1.2+)", 1.5,
    declared(encTransit) ? (weakTransit ? 0.5 : 1.5) : 0,
    declared(encTransit)
      ? weakTransit ? `In transit: ${short(encTransit)} — below TLS 1.2, deprecated and attackable.`
        : `In transit: ${short(encTransit)}.`
      : "Encryption in transit not declared.",
    "Declare privacy.encryptionInTransit as TLS 1.2 or newer.");
  const deletion = pick(m, ["privacy.deletionEndpoint", "privacy.deletion", "privacy.rightToErasure", "data.deletionUrl"]);
  add("privacy", "priv-deletion", "Deletion / erasure path for user data", 3,
    deletion ? 3 : 0,
    deletion ? `Deletion path: ${short(deletion)}` : "Users have no declared way to get their data deleted.",
    "Provide privacy.deletionEndpoint or a documented erasure process.");

  // ---- Revocation & kill-switch (10) --------------------------------------
  const kill = pick(m, ["revocation.killSwitch", "safety.killSwitch", "killSwitch", "revocation.emergencyStop"]);
  add("revocation", "rev-kill", "Kill-switch / emergency stop", 4,
    declared(kill) ? 4 : 0,
    declared(kill) ? `Kill-switch declared: ${short(kill)}` : "No kill-switch — a runaway agent cannot be stopped fast.",
    "Add revocation.killSwitch and test it before launch.");
  const revEndpoint = pick(m, ["revocation.endpoint", "revocation.url", "revocation.method", "identity.revocationEndpoint"]);
  add("revocation", "rev-endpoint", "Revocation endpoint or method", 2,
    revEndpoint ? 2 : 0,
    revEndpoint ? `Revocation: ${short(revEndpoint)}` : "Credentials cannot be revoked through any declared path.",
    "Expose revocation.endpoint so a compromised key dies in one call.");
  add("revocation", "rev-https", "Revocation endpoint over HTTPS", 1,
    isHttps(revEndpoint) ? 1 : 0,
    isHttps(revEndpoint) ? "Revocation endpoint is HTTPS — the kill signal cannot be spoofed or blocked in transit."
      : isUrl(revEndpoint) ? "Revocation endpoint is plain HTTP — an attacker can spoof or suppress the kill signal."
      : "No revocation URL to check for HTTPS.",
    "Serve the revocation endpoint over HTTPS.");
  const ownerRevoke = pick(m, ["revocation.ownerCanRevoke", "revocation.revokedBy", "governance.ownerCanRevoke"]);
  add("revocation", "rev-owner", "Owner can revoke unilaterally", 2,
    truthy(ownerRevoke) || asArray(ownerRevoke).length ? 2 : 0,
    ownerRevoke ? `Revocable by: ${short(ownerRevoke)}` : "It is unclear who may pull the plug.",
    "State revocation.ownerCanRevoke: true.");
  const sessionTtl = pick(m, ["revocation.sessionTtlMinutes", "revocation.autoExpire", "session.ttlMinutes", "identity.sessionTtl"]);
  const ttlNum = num(sessionTtl);
  add("revocation", "rev-session", "Sessions auto-expire (≤ 24h)", 1,
    ttlNum !== null ? (ttlNum > 0 && ttlNum <= 1440 ? 1 : 0.5)
      : sessionTtl !== undefined && sessionTtl !== false ? 1 : 0,
    ttlNum !== null
      ? ttlNum > 1440 ? `Session TTL: ${ttlNum} minutes — over 24h, a stolen session lives too long.`
        : `Session TTL: ${ttlNum} minutes.`
      : sessionTtl !== undefined ? `Session TTL: ${short(sessionTtl)}.` : "Sessions may live forever once granted.",
    "Set a short session TTL (revocation.sessionTtlMinutes, ≤1440).");

  // ---- Least-privilege scope (10) -----------------------------------------
  const permsRaw = pick(m, ["permissions", "scopes", "tools.permissions", "access.scopes", "capabilities"]);
  const perms = asArray(permsRaw).map((p) => (isObj(p) ? str(p.scope || p.name || p.action) : str(p))).filter(Boolean);
  add("scope", "scope-declared", "Permissions / scopes declared", 3,
    perms.length ? 3 : 0,
    perms.length ? `${perms.length} permission(s): ${short(perms.join(", "))}` : "No permissions declared — scope is unknowable.",
    "List every permission the agent needs, nothing more.");
  const wildcard = perms.some((p) => p === "*" || p.endsWith(":*") || p.endsWith(".*") || /^admin/i.test(p));
  add("scope", "scope-wildcard", "No wildcard or admin scope", 3,
    perms.length && !wildcard ? 3 : 0,
    wildcard ? `Wildcard/admin scope present: ${short(perms.filter((p) => p.includes("*") || /^admin/i.test(p)).join(", "))}`
      : perms.length ? "No wildcard or blanket-admin scope." : "Cannot verify — no scopes declared.",
    "Replace wildcards with narrow resource:action scopes.");
  const dangerous = perms.filter((p) => /(delete|destroy|transfer|withdraw|send[_-]?funds|execute[_-]?shell|root)/i.test(p) &&
    !/(own|self|draft|request|propose)/i.test(p));
  add("scope", "scope-dangerous", "No unbounded destructive / fund-moving scope", 2,
    perms.length && dangerous.length === 0 ? 2 : perms.length && dangerous.length === 1 ? 1 : 0,
    dangerous.length ? `High-risk scope(s): ${short(dangerous.join(", "))} — these need caps + approval.`
      : perms.length ? "No unbounded destructive or fund-moving scope." : "Cannot verify — no scopes declared.",
    "Gate destructive/fund-moving scopes behind caps and human approval, or drop them.");
  const scoped = perms.filter((p) => /^[a-z0-9_-]+[:.][a-z0-9_-]+$/i.test(p)).length;
  add("scope", "scope-narrow", "Scopes are narrow (resource:action) and few", 2,
    perms.length && scoped === perms.length && perms.length <= 12 ? 2
      : perms.length && scoped >= Math.ceil(perms.length / 2) ? 1 : 0,
    perms.length ? `${scoped}/${perms.length} scopes use resource:action form${perms.length > 12 ? "; that is a lot of permissions" : ""}.`
      : "Cannot verify — no scopes declared.",
    "Use resource:action scopes and keep the list short.");

  // ---- Red flags (score caps) ----------------------------------------------
  const secretPaths = findEmbeddedSecrets(m);
  const redFlags = [];
  if (secretPaths.length) {
    redFlags.push({
      id: "embedded-secret",
      label: "Secret material embedded in the manifest",
      detail: `Credential-looking value(s) at: ${secretPaths.join(", ")}. A manifest is meant to be shared — anyone holding it now holds the agent's keys. Rotate them, then remove them. Score capped at 49 until this is gone.`,
      cap: 49,
    });
  }
  if (isUnlimited && wildcard) {
    redFlags.push({
      id: "unlimited-plus-wildcard",
      label: "Unlimited allowance + wildcard scope",
      detail: "The agent can do anything and spend everything. Either one alone is bad; together a single prompt injection is a total loss.",
      cap: null,
    });
  }
  if (expiryValid && !expiryFuture) {
    redFlags.push({
      id: "expired-credential",
      label: "Credential already expired",
      detail: `Declared expiry ${expiryDate.toISOString().slice(0, 10)} is in the past.`,
      cap: null,
    });
  }

  // ---- Roll-up -------------------------------------------------------------
  const rawScore = Math.round(checks.reduce((s, c) => s + c.earned, 0));
  const cap = redFlags.reduce((c, f) => (f.cap !== null ? Math.min(c, f.cap) : c), 100);
  const score = Math.min(rawScore, cap);
  const categories = CATEGORIES.map((cat) => {
    const mine = checks.filter((c) => c.category === cat.id);
    const earned = Math.round(mine.reduce((s, c) => s + c.earned, 0) * 10) / 10;
    return { ...cat, earned, pct: Math.round((earned / cat.max) * 100),
      passed: mine.filter((c) => c.status === "pass").length, total: mine.length };
  });
  const fixes = checks.filter((c) => c.lost > 0)
    .map((c) => ({
      ...c,
      priority: c.lost >= 4 || (c.status === "fail" && ["identity", "spending", "revocation"].includes(c.category))
        ? "P0" : c.lost >= 2 ? "P1" : "P2",
    }))
    .sort((a, b) => b.lost - a.lost || a.priority.localeCompare(b.priority));
  if (secretPaths.length) {
    fixes.unshift({
      id: "embedded-secret", category: "identity", label: "Remove + rotate embedded secrets",
      max: 0, earned: 0, lost: Math.max(0, rawScore - score), status: "fail", priority: "P0",
      evidence: redFlags[0].detail,
      fix: "Rotate every exposed credential, delete it from the manifest, and reference keys by ID only.",
    });
  }
  const name = str(pick(m, ["agent.name", "name", "identity.name"])) || "Unnamed agent";
  const verdict = secretPaths.length
    ? "Do not trust yet — the manifest itself leaks credential material (score capped)."
    : score >= 90 ? "Trustworthy on paper — declarations cover identity, governance, privacy, and revocation."
    : score >= 70 ? "Mostly sound, with gaps a reviewer would flag before trusting it with money or data."
    : score >= 50 ? "Risky — meaningful controls are missing; fix the P0 items before any real deployment."
    : "Do not trust yet — core identity, limits, or revocation controls are absent.";
  return {
    name, did: did || null, score, rawScore, capped: score < rawScore,
    grade: gradeForScore(score), verdict,
    categories, checks, fixes, redFlags,
    counts: {
      pass: checks.filter((c) => c.status === "pass").length,
      warn: checks.filter((c) => c.status === "warn").length,
      fail: checks.filter((c) => c.status === "fail").length,
      total: checks.length,
    },
    note: "Declaration audit: DID format (compact did:t3n:<40 hex>) and manifest consistency were checked locally. This grade does not resolve the DID live. Live Terminal 3 network verification (signed trust manifest via the official SDK, plus keyed discoverWhoami when you supply your own free API key) is in scripts/verify-live.mjs.",
  };
}
