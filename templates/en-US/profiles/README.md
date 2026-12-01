---
status: Current
owner: docs-template
last_verified: 2026-10-20
---

# Starting profiles

Profiles choose documents, not architecture or project facts. minimal is the default for any software project.

[profiles.json](profiles.json) is the machine-readable source. Each profile shares six core Markdown documents and one conditional intake guide, plus tooling. Start with the closest profile; add another through incremental update only when needed, rather than combining every profile.

| Profile | Use |
|---|---|
| minimal | Any small project, script, data system, desktop, mobile, or firmware |
| cli-tool | [Command-line tools](cli-tool/README.md) |
| web-saas | [Web applications and services](web-saas/README.md) |
| library-sdk | [Libraries and SDKs](library-sdk/README.md) |
| agent-platform | [Products implementing agents](agent-platform/README.md) |
| software-automation | [Automation products](software-automation/README.md) |
| multi-agent | [Explicit parallel development](multi-agent/README.md) |

See [initialization](../NEW_PROJECT_CHECKLIST.md) and [migration](../MIGRATION.md). Existing projects keep their confirmed sources rather than replacing them with sample content.
