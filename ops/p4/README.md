# P4 Operations Pack

This folder contains reusable, provider-neutral operational controls.

- `operations-contract.json` — project-specific status/evidence contract. The committed baseline deliberately says NOT CONFIGURED and NOT RUN.
- `runbooks/` — procedures to adapt to the actual hosting, database, storage and monitoring providers.
- `evidence/` — blank templates for restore, rollback, alert-delivery and incident-tabletop drills.

Do not add passwords, tokens, connection strings, real customer data, raw backups or unredacted incident logs here. Store evidence in an access-controlled location and put only a safe reference in the contract.

The contract validator checks consistency and safe defaults only. It is not a cloud configuration scanner or a substitute for real restore, alert-delivery, incident-tabletop or rollback drills. Evidence timestamps for restore, alert, incident-tabletop and rollback drills must be valid ISO-8601 UTC timestamps ending in `Z`. The validator rejects offset timestamps and invalid dates.

 P4 completion is separate from P5 production approval.
