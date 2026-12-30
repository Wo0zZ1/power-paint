# Power Paint engineering guide

## Structure and code style

- Avoid nested ternaries. Use guard clauses, named helpers or typed lookups for multi-way decisions. Keep email markup in React Email templates and translations in locale files. Leave transport and scheduling independent of rendering.

- Keep each service responsible for its data. Exchange validated contracts through the owning API or an event. Update `packages/contracts` and its exports together. Follow the owning package's Prisma schema and migration conventions.
- In `apps/web`, follow Feature-Sliced Design. Compose screens in routes, widgets and features. Keep business logic and server state in the owning slice's model, transport in its API layer, and rendering in UI. Place cross-domain primitives in shared. Avoid peer imports between slices of the same layer and circular barrel imports.
- Use the workspace's ESLint, TypeScript and Prettier configuration. Group built-in, external, internal and relative imports consistently with nearby files. Use type-only imports for types. Preserve side-effect import order and client directives.
- Keep changes local. Avoid unrelated formatting, speculative abstractions and duplicate DTOs. Use English identifiers and technical messages, Russian test names and Russian comments explaining non-obvious decisions.
- Use the project's shadcn primitives, semantic tokens, Inter and Lucide. Localize user-facing strings in every supported locale. Preserve keyboard access, focus, reduced motion and responsive layouts. Hide actions unavailable to a role and enforce the permission on the server.

## Server state and async work

- Encapsulate TanStack Query hooks and options in models. Build stable, serializable keys in domain factories such as `boardsKeys`. Use the same factory for prefetch, hydration, hooks, cancellation, invalidation and cache writes. Cross-slice roots shared by unrelated mutations belong in `shared/api/queryKeys.ts`.
- Include each response-changing filter and scope in the key. Use separate branches for detail, finite list and infinite list data. Isolate account-specific data by viewer or by a session-scoped client. Never put credentials, mutable instances, callbacks or the current infinite page cursor in keys.
- Model the effects of mutations explicitly. Match the narrowest applicable key prefix and handle failed optimistic updates. Preserve offline operation IDs and revisions across retries. Forward cancellation signals where supported and guard against stale responses and duplicate submission.
- Keep drafts and ephemeral UI state local. Use dedicated controllers for Yjs, presence, pointer interactions and other streams with independent lifecycles. Dispose subscriptions, observers and timers.
- Validate external inputs. Check access before returning data. Keep secrets server-side. Treat private names, email addresses and signed links as sensitive when handling errors and logs.

## Validation and delivery

- Identify affected roles and observable behavior first. Cover one regression or meaningful failure case. Prefer module-level tests with real cache semantics and mock only external boundaries. Test UI by accessible name and role. Avoid assertions on source text. Keep routine tests under one second including setup and teardown.
- Format only edited files. Run scoped lint, affected type checks and tests from each package. Check both direct consumers and prefetch paths for shared query changes. For visual changes compare desktop and mobile in both themes with authorized data.
- Before submitting a PR, follow `.github/workflows/ci.yml` for full type checks, web lint and unit suites. Use isolated test configuration and disposable services for integrations. Report skipped checks and their impact. Use the existing build scripts for changed packages.
- Keep each task in a separate PR. For stacked work, verify each base and head and describe only the delta from the parent. Publish and merge only with the user's authorization.
