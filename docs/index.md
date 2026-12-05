# bet-herox docs

Read the running model first. Version 1 is the one-process record. A file wins only on the decision it owns.

```sh
npm install --prefix docs
npm run docs:dev
```

The site listens on http://127.0.0.1:5173.

## 1. Running model

Version 2. A transaction stops at one service.

| Order | Page | Decides |
|---|---|---|
| 1 | [Domain theory](./domain/v2/domain-theory.md) | What "business", "domain", "rule", and "data" mean |
| 2 | [Strategic design](./domain/v2/strategic-design.md) | Which context owns a fact |
| 3 | [Concepts](./domain/v2/concepts.md) | Whether a named thing is a concept, data, or a rule |
| 4 | [Language](./domain/v2/ubiquitous-language.md) | The word |
| 5 | [Tactical design](./domain/v2/tactical-design.md) | The event, the invariant, and which transaction keeps it |

The reading order is also [domain/v2/README.md](./domain/v2/README.md).

## 2. Running cut

How that model is split across processes. [distributed-v2.md](./system/distributed-v2.md) wins on the service cut, the streams, and the sagas.

| Page | Decides |
|---|---|
| [Service cut](./system/distributed-v2.md) | Which process owns which state |
| [Move order](./system/distributed-v2-plan.md) | The order of that move |
| [Handbook](./system/handbook-coverage-plan.md) | Deadline, trace, and the internal token |
| [BFF](./system/bff-plan.md) | The public edge |
| [Dead code](./system/dead-code-plan.md) | Which unloaded trees to delete |
| [UML diagrams](./system/uml.md) | Architecture, aggregate, state, and sequence diagrams |

## 3. Operations

How to run the cluster. A guide is the thing you do. The plan next to it is why.

| Do this | Why |
|---|---|
| [Deploy](./operations/k8s-deploy-guide.md) | [Infra plan](./operations/k8s-infra-plan.md) |
| [Monitoring](./operations/k8s-monitoring-guide.md) | [Monitoring plan](./operations/k8s-monitoring-plan.md) |
| [Runbook](./operations/ops-runbook.md) | Replay a stuck outbox row |

The public edge, secrets, and disks are installed. The record of that raise is the [hardening plan](./operations/k8s-hardening-plan.md). The dump, the Redis append-only file, and the on-call page are the [production plan](./operations/k8s-production-plan.md). Both are installed on this minikube. The operator path is the deploy guide and the runbook.

## 4. Version 1 record

One process and one MySQL database. These files stay. Do not edit them to match version 2.

[domain/v1/README.md](./domain/v1/README.md)

## 5. Evaluation snapshot

[The 2026-11-28 review](./record/ddd-evaluation.md). The paths inside it are the paths of that day.

## 6. Local machine

[The 2026-12-05 request-rate record](./record/localhost-1m-rps.md). A trivial body on this Mac. It does not measure the game API.

[The same day: empty response, one MongoDB read, and 10,000 real stakes](./record/mot-trieu-request.md). A gave one hour to think through the problem A had just set. The measurements are what that problem becomes once a request has to do something. An AI does not delete the wait.

[The person who set that question](./record/nguoi-ra-de.md). What A and B said at the table, including “don’t think I’m stupid.”
