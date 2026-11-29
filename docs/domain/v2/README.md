# Version 2

These files were copied from the version 1 documents in [../v1/README.md](../v1/README.md) and edited for the running cut. The version 1 files stay version 1. Do not edit a version 1 file to match a change here.

Read in this order.

| File | Decides |
|---|---|
| [domain-theory.md](./domain-theory.md) | What "business", "domain", "rule", and "data" mean. Unchanged from version 1 |
| [strategic-design.md](./strategic-design.md) | The slices, the contexts, and how they relate now that a transaction stops at one service |
| [concepts.md](./concepts.md) | Whether a named thing is a concept, data, or a rule. The balance is the ledger stream |
| [ubiquitous-language.md](./ubiquitous-language.md) | The game words. They did not gain a mechanism word |
| [tactical-design.md](./tactical-design.md) | Events, invariants, and which result is a local transaction or a process |

[../distributed-v2.md](../../system/distributed-v2.md) wins if it disagrees with this folder about the service cut, which state is a stream, or which process is a saga. [../distributed-v2-plan.md](../../system/distributed-v2-plan.md) is the order of that move. [../handbook-coverage-plan.md](../../system/handbook-coverage-plan.md) is the mechanisms on top of it. [../bff-plan.md](../../system/bff-plan.md) is the public edge and is not built yet. [../ops-runbook.md](../../operations/ops-runbook.md) is how to replay a stuck outbox row.

Saga, outbox, fencing token, and idempotency key are mechanism words. They are not new game words.
