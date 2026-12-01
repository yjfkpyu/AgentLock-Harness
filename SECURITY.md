# Security Policy

## Local-First Security Architecture

AgentLock Harness is designed as a **zero-dependency, local-first** engineering harness (`Node.js >= 18`):

- **Zero Third-Party Runtime Dependencies**: `package.json` keeps `dependencies` empty to minimize supply-chain exposure.
- **Local Web Console (`alh ui`) Defense-in-Depth**:
  - Strictly binds to `127.0.0.1` only (never `0.0.0.0`).
  - Generates a per-launch 24-byte cryptographic random session token verified via `crypto.timingSafeEqual` and scrubbed from browser URLs via `history.replaceState`.
  - Enforces `X-ALH-Token`, `Host` allowlist (DNS Rebinding protection), `Origin` + `Sec-Fetch-Site` allowlist (CSRF protection), per-request nonce Content-Security-Policy, `X-Frame-Options: DENY`, and `X-Content-Type-Options: nosniff`.
  - Never writes UI assets or hidden state files into inspected repositories; destructive/write actions require explicit confirmation.
- **Deterministic File & Git Guardrails**:
  - Lexical path-escape and symlink rejection across document tooling, harness writers, and legacy-doc archival (`assertSafeDestination`).
  - L4 Hooks (`pre-tool-guard.mjs`) and universal Git Hooks (`staged-guard.mjs`) block secret files (`.env*`, keys) and enterprise `policy.json` approval-gated paths locally with zero external network calls.
  - Zero-PII telemetry (`audit.mjs`) logs only event source, action, matched rule category, and duration — never raw shell commands, credentials, or file contents.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security vulnerabilities (such as path traversal, hook bypass, CSRF/DNS-rebinding in `alh ui`, or command injection).

Instead, report vulnerabilities privately via GitHub Security Advisories:
- https://github.com/yjfkpyu/AgentLock-Harness/security/advisories/new

Include reproduction steps, affected version, Node.js version, OS, and impact assessment. We aim to acknowledge reports within 72 hours and coordinate a fix before public disclosure.
