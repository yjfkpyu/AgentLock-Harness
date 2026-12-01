---
description: Test integrity rules: forbid weakened assertions, fake-green over-mocking, and untested public entrypoints
globs: ["tests/**", "test/**", "**/*.test.*", "**/*.spec.*"]
alwaysApply: false
---

# Test Integrity Rules (Path-Scoped)

1. **Never Weaken Assertions**: When a valid test fails, fix the implementation—never delete/loosen assertions or add `.skip` to force green CI.
2. **No Fake-Green Over-Mocking**: Never mock the core logic under test; restrict mocks strictly to external network, clock, or irreversible side effects.
3. **Verify Active Entrypoints**: Pair unit tests with integration checks exercising real public exports, routes, or CLI entrypoints.
