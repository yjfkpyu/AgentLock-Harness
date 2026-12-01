---
description: Core source safety & boundary rules: zero hardcoded secrets, no silent exception swallowing, explicit input validation
globs: ["src/**", "lib/**", "app/**", "packages/**", "cmd/**"]
alwaysApply: false
---

# Core Source Safety & Boundary Rules (Path-Scoped)

1. **Zero Hardcoded Secrets**: Never embed API keys, tokens, passwords, or private connection strings in source files; load via controlled environment/secret stores.
2. **No Silent Error Swallowing**: Handle caught errors with explicit context, structured error propagation, or intentional fallback—never hide failures in empty catch blocks.
3. **Validate External Boundaries**: Enforce type, size, and path-traversal checks at every external or cross-module boundary.
