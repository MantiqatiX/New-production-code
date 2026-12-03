# Source Integration Notes (source snapshot: 2026-12-01)

Primary product/source repository: `MantiqatiX/mantiqatiX`  
Supporting implementation/contract repository: `MantiqatiX/Manty`

The source integration map describes an existing Production Supabase system with 138 public tables, 317 applied migration records and 43 Edge Functions at the time of its read-only snapshot. It states that legacy local JSON and seed data are not Production sources of truth and that existing tables/functions must be reused instead of recreated.

## Rules retained in this import

1. Use Supabase Auth identity and active `user_memberships`; never trust caller-supplied role, tenant, business or branch identifiers as authorization proof.
2. Resolve platform administrator status through the server-side registry/RPC; do not infer it from browser state or editable membership JSON.
3. Keep order totals, price calculations, payment state, wallet balances, commissions and settlements server-authoritative.
4. Do not bulk-convert public directory records into owned businesses.
5. Do not add parallel legacy tables or use local JSON as Production storage.
6. Do not apply historical migrations or deploy imported Edge Functions until the exact current Production schema, function contract, RLS policies and positive/negative authorization tests are reviewed.
7. Catalogue price-write actions remain disabled in the source contract pending a separate release gate; do not bypass that restriction with direct table writes.

These notes summarize a dated source document; they are not live database verification or Production certification.
