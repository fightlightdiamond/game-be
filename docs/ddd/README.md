# DDD refactor documents

Read the current model in this order.

| File | Decides |
|---|---|
| [domain-theory.md](./domain-theory.md) | What "business", "domain", "rule", and "data" mean |
| [strategic-design.md](./strategic-design.md) | The slices, the contexts, and how they relate |
| [concepts.md](./concepts.md) | Whether a named thing is a concept, data, or a rule, and the sentence of that rule |
| [ubiquitous-language.md](./ubiquitous-language.md) | The word that is spoken and used as a class or method name |
| [tactical-design.md](./tactical-design.md) | Domain events, invariants, entities and value objects, domain services, and repository interfaces |
| [refactor-plan.md](./refactor-plan.md) | The order of code changes that bring `src/modules` onto this model |

The files above are version 1. They describe the model the code runs now: one process and one database. [distributed-v2.md](./distributed-v2.md) is the next model. It keeps these contexts and these words, and it decides the service cut, which state is an event stream, and which process is a saga. [distributed-v2-plan.md](./distributed-v2-plan.md) is the order of the move. Until the code moves, version 1 wins. [handbook-coverage-plan.md](./handbook-coverage-plan.md) is the order after step 7. It adds the handbook mechanisms on the business that is already running. It does not add a game rule, and it does not replace the version 2 cut.

When two files disagree, use the file that owns that decision. A spelling disagreement is settled by the ubiquitous language. A kind disagreement is settled by concepts. A game disagreement is settled by the strategic design. A definition of "domain" or "rule" is settled by the domain theory. A disagreement about the payload of a domain event, about who may handle it, about which rule is an invariant and which transaction keeps it, about whether a named thing is an entity or a value object, or about whether an operation is a domain service or a repository of one aggregate root, is settled by the tactical design.
