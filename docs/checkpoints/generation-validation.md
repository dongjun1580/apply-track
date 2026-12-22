# Generation migration validation checkpoint

- Worktree: H:/apply-track-generation-validation
- Branch: test/letter-generation-migration
- Base: 8630c65
- Status: preservation probe draft saved; V16 DDL pending from backend worker.
- Script: scripts/check-letter-generation-migration.py emits isolated transaction SQL and rolls back. No credentials or database connections.
- Covered draft fixtures: MANUAL DRAFT, CONFIRMED, submitted letter reference.
- Not executed; reviewed extraction and new constraints will be added after V16 is available.
- Next: inspect actual V16, add exact source FK/inflight/import uniqueness tests; root executes against PostgreSQL.
