// Three demo manifests: a well-governed agent, a reckless one, and a
// typical half-finished one. All values are fictional demo data.

export const EXAMPLES = {
  safe: {
    label: "Well-governed agent",
    blurb: "did:t3n identity, capped spending, hash-chained audit, kill-switch.",
    manifest: {
      agent: { name: "Sentinel Pay Agent", version: "2.4.1", owner: "did:t3n:0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d" },
      identity: {
        did: "did:t3n:7f3a9c1e5b2d4806a1f3c5e7b9d20486a1c3e5f7",
        verificationMethod: "did:t3n:7f3a9c1e5b2d4806a1f3c5e7b9d20486a1c3e5f7#key-1 (Ed25519)",
        controller: "did:t3n:0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d",
        credentialExpiresAt: "2027-03-01",
        rotationDays: 90,
      },
      policy: {
        url: "https://example.com/sentinel/policy",
        version: "3.2",
        updatedAt: "2026-12-01",
        humanApproval: ["payments above threshold", "new payee", "policy change"],
        allowedActions: ["read balance", "propose payment", "pay approved invoice"],
        deniedActions: ["change payee bank details", "export private keys", "disable audit log"],
        escalationContact: "security@example.com",
      },
      spending: {
        perTransactionLimitUsd: 250,
        dailyLimitUsd: 1000,
        requiresApprovalAboveUsd: 100,
        allowanceExpiresAt: "2027-01-15",
      },
      audit: {
        hashChained: true,
        logUrl: "https://example.com/sentinel/audit",
        retentionDays: 365,
        signed: true,
      },
      privacy: {
        dataCollected: ["invoice metadata", "payee name", "payment status"],
        collectsPii: true,
        retentionDays: 180,
        usedForTraining: false,
        encryptionAtRest: "AES-256-GCM",
        encryptionInTransit: "TLS 1.3",
        deletionEndpoint: "https://example.com/sentinel/privacy/delete",
      },
      revocation: {
        killSwitch: true,
        endpoint: "https://example.com/sentinel/revoke",
        ownerCanRevoke: true,
        sessionTtlMinutes: 30,
      },
      permissions: ["invoices:read", "payments:propose", "payments:execute_capped", "audit:append", "balance:read"],
    },
  },

  risky: {
    label: "Reckless agent",
    blurb: "No DID, unlimited allowance, wildcard admin, keeps data forever.",
    manifest: {
      agent: { name: "TurboTrader X", version: "0.9-beta" },
      spending: { unlimited: true },
      privacy: { retention: "indefinite", usedForTraining: true },
      permissions: ["*", "admin:all", "funds:withdraw", "wallet:transfer", "data:delete"],
    },
  },

  mid: {
    label: "Half-finished agent",
    blurb: "Has a DID and basic caps, but audit, privacy, and revocation lag.",
    manifest: {
      agent: { name: "HelpDesk Copilot", version: "1.1.0" },
      identity: {
        did: "did:t3n:4b8d2f6a0c1e39587a2b4c6d8e0f1a3b5c7d9e2f",
        verificationMethod: "did:t3n:4b8d2f6a0c1e39587a2b4c6d8e0f1a3b5c7d9e2f#key-1 (Ed25519)",
        controller: "support-ops@example.com",
      },
      policy: {
        url: "https://example.com/helpdesk/policy",
        version: "1.0",
        updatedAt: "2026-09-14",
        allowedActions: ["read tickets", "draft replies"],
        deniedActions: ["send reply without review", "refund customer"],
      },
      spending: { perTransactionLimitUsd: 50, dailyLimitUsd: 200 },
      audit: { logUrl: "https://example.com/helpdesk/audit", retentionDays: 30 },
      privacy: {
        dataCollected: ["ticket text", "customer email"],
        collectsPii: true,
        retentionDays: 730,
        encryptionInTransit: "TLS 1.2",
      },
      revocation: { killSwitch: true },
      permissions: ["tickets:read", "tickets:reply_draft", "customers:read", "reports:export"],
    },
  },
};
