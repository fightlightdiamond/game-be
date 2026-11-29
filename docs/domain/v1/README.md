# DDD refactor documents

Version 1 stays in this folder. It is the one-process model. Version 2 is the running cut. Read it in [../v2/README.md](../v2/README.md).

| File | Decides |
|---|---|
| [domain-theory.md](./domain-theory.md) | What "business", "domain", "rule", and "data" mean |
| [strategic-design.md](./strategic-design.md) | The slices, the contexts, and how they relate in one process |
| [concepts.md](./concepts.md) | Whether a named thing is a concept, data, or a rule, and the sentence of that rule |
| [ubiquitous-language.md](./ubiquitous-language.md) | The word that is spoken and used as a class or method name |
| [tactical-design.md](./tactical-design.md) | Domain events, invariants, entities and value objects, domain services, and repository interfaces, including a shared transaction |
| [refactor-plan.md](./refactor-plan.md) | The order of code changes that brought `src/modules` onto version 1 |

[../../system/distributed-v2.md](../../system/distributed-v2.md) wins on the service cut, on which state is an event stream, and on which process is a saga. [../../system/distributed-v2-plan.md](../../system/distributed-v2-plan.md) is the order of that move. [../../system/handbook-coverage-plan.md](../../system/handbook-coverage-plan.md) adds the handbook mechanisms on that cut. It does not add a game rule. [../../system/bff-plan.md](../../system/bff-plan.md) is the public edge and is not built yet. [../../operations/ops-runbook.md](../../operations/ops-runbook.md) is the replay of a stuck outbox row.

When two files disagree, use the file that owns that decision. A spelling disagreement is settled by the ubiquitous language of the version you are reading. A kind disagreement is settled by concepts. A game disagreement inside one version is settled by that version's strategic design. A definition of "domain" or "rule" is settled by the domain theory. A disagreement about the payload of a domain event, about who may handle it, about which rule is an invariant and which transaction keeps it, about whether a named thing is an entity or a value object, or about whether an operation is a domain service or a repository of one aggregate root, is settled by that version's tactical design. A disagreement about a cross-service transaction is settled by version 2.
