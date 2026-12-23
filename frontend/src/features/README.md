# Feature modules

Place domain code under `src/features/<domain>/`. Before adding a module, check for an existing public service or shared component so the same contract is not implemented twice.

## Module conventions

- `pages/` contains route-level screens and domain composition.
- `components/` contains UI used only by that domain. Shared UI belongs in `src/components/`.
- `services/` or a `*Service.js` file contains API calls and data coordination, never page markup.
- `mock/` contains local mock adapters or MSW data. UI components must not read or write `localStorage` directly.
- Other domains should import a feature's public service/component entry point, not its internal files.
- Add matching request handlers in `src/mocks/handlers.js` and keep their request and response shapes aligned with the backend contract.
- Use `src/api/client.js` for HTTP calls so the shared base URL, auth token and 401/403 handling apply.

## Existing domains

- `auth/`: storefront and internal authentication.
- `chatbot/`: customer assistant.
- `inventory/`: stock lookup, reservation, release and adjustment.
- `operations/`: order and inventory portal wireframes.

## Inventory service contract

Import the shared service with:

```js
import { InventoryService } from '@/features/inventory/InventoryService.js'
```

Methods return the unwrapped `data` payload. The MSW handlers implement the same HTTP paths in mock mode.

| Method | Input | Returned fields |
| --- | --- | --- |
| `getStock(productId)` | Product id | `product_id`, `available`, `reserved` |
| `reserve(productId, quantity, reference)` | Product id, positive quantity, optional reference | Reservation `id`, `product_id`, `quantity`, `status`, `available` |
| `release(reservationId)` | Reservation id | Reservation fields with released status |
| `adjust(productId, delta, reason)` | Product id, nonzero integer delta, reason | `product_id`, `delta`, `reason`, `available` |

The mock internal Staff account is `st001` with the shared demo password `Demo@123`. Its seeded display profile and role are defined with the other internal demo accounts in `src/mocks/handlers.js`.
