# Shared finance domain

Platform-independent ledger calculations, record operations, workspace encoding, and shared
debt projections used by the React web and Expo apps. Amounts are integer Philippine centavos.
The web app re-exports these modules to preserve its existing imports and test coverage.

Native entry points call `configureFinanceIds` with Expo Crypto's `randomUUID` before creating
records. Keep browser APIs and native imports out of these modules.
