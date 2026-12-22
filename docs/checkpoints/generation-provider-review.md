# Generation provider review checkpoint

- Worktree: H:/apply-track-generation-provider-review
- Branch: fix/generation-consented-provider
- Base: feature/ai-letter-generation at 6c3c234
- Patches: bb8c349, c418ec3. Prompt carries immutable provider/model names; worker refuses changed configuration before dispatch; unit test checks both mismatches and no dispatch/call.
- Root executes compilation/tests; this worktree has not executed them.
- Earlier independent migration and worker/output patches are on test/letter-generation-migration and already delivered to integration.
- Read-only final review checked owner/exact-source FK, app/job dispatch lock order, lease fencing, at-most-once root import, AI fork provenance, and manual/import replay separation.
- Before a real provider is introduced, bind the browser-displayed provider/model to the POST consent policy; current generic policy version alone does not prove the displayed configuration is still current. Production provider remains unavailable.
