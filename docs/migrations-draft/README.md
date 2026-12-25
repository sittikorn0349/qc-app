# Draft migrations 032–035 (work order "bluebeam gap", 23 Dec 2569)

**Not in `supabase/migrations/` on purpose.** `scripts/deploy.sh` refuses to publish while the live database is older
than the newest file there, so a file in that folder blocks every deploy until it is run. Move a file to
`supabase/migrations/` only after the owner approves it — and run 026/027/029/030 first.

| file | for | what |
|---|---|---|
| 032 policy_consents | W10 | who accepted which version of the privacy policy / terms |
| 033 drawings | W12–W15 | a project drawing register: sheets, revisions, areas on a sheet (today a drawing exists only inside each report's `plan.sheets`, matched by sheet name) |
| 034 evidence_seals | W16 | insert-only seal per signed report version + public `verify_seal(code)` |
| 035 company_plan | W20 | quota and trial on the existing `company` row, enforced on new projects and new members |
| 044 plan_professional | plan | numbered baselines with a reason and frozen dates; plan % and weekly answers refused on the server while a hold point is open. Does not bump `qc_schema()`. Test: `plan.test.mjs` |

Each was applied on top of 001–030 in PGlite with the RLS test suite (`supabase/tests/rls.test.mjs`) — see the PR.
Run the checks: copy 001–030 and these files into one folder, then `MIG_DIR=<folder> node drafts.test.mjs`.

Each file bumps `qc_schema()`. **Renumber when moved**: 031 is taken by the share-link/security migration (PR #1), so
these start at 032 or later, depending on whether the contractor-contacts migration goes first. Change the number in the
file name (and its date, so it sorts after the newest migration), in the header and in `qc_schema()` together. A database restored from a backup keeps the number it had.
