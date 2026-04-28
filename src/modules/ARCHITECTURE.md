# Backend Module Layering

Each module is being migrated to the following separation:

- `domain/`: entities, value objects, repository contracts, pure business rules.
- `application/`: use cases and orchestration.
- `infrastructure/`: Prisma/Stripe/adapters.
- `presentation/`: controllers, guards, DTOs, HTTP concerns.

Current pass secures and hardens auth/orders/payments flows first while preserving existing public API behavior where possible.
