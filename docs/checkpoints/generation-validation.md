# Generation migration validation checkpoint

- Worktree: H:/apply-track-generation-validation
- Branch: test/letter-generation-migration
- Base: 8630c65
- Status: probe saved against V16 draft and agreed AI lineage correction; not executed.
- Script: scripts/check-letter-generation-migration.py emits isolated transaction SQL and rolls back. No credentials or database connections.
- Covered draft fixtures: MANUAL DRAFT, CONFIRMED, submitted letter reference.
- Added reviewed extraction preservation; exact extraction/file FK, in-flight uniqueness, dispatched state, AI provenance, imported-root uniqueness, AI fork lineage checks.
- Next: root integrates backend V16 with agreed AI lineage correction and executes probe against PostgreSQL. No actual provider calls or credentials involved.
- Worker implementation corrections saved: dispatched provider exceptions become OUTCOME_UNKNOWN; POSTING/QUESTION attribution; single active actual callable capacity retained after timeout until callable finishes. Future timeout does not cancel and pretend termination. Duration constructor is package-private for bounded tests.
- Validator belongs to application; blank/control/oversize checks and fixed factuality/completeness warnings retained.
- Added five output tests and four worker tests. Not executed; root runs integrated tests. Production dependency files copied locally solely to author tests are untracked and excluded from commit.
- Probe updated for explicit provider_name/model_name fields; active-job duplicate INSERT uses explicit columns.
