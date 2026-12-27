# Draft migrations 040, 041, 046, 048 (work order "bluebeam gap", 23 Dec 2569)

**Not in `supabase/migrations/` on purpose.** `scripts/deploy.sh` refuses to publish while the live database is older
than the newest file there, so a file in that folder blocks every deploy until it is run. Move a file to
`supabase/migrations/` only after the owner approves it — and after everything up to 038 (Phase 0) has been run.

| file | for | what |
|---|---|---|
| 048 policy_consents | W10 | who accepted which version of the privacy policy / terms |
| 040 drawings | W12–W15 | a project drawing register: sheets, revisions, areas on a sheet (today a drawing exists only inside each report's `plan.sheets`, matched by sheet name) |
| 041 evidence_seals | W16 | insert-only seal per signed report version + public `verify_seal(code)`; reads the signatures made by 036 |
| 044 plan_professional | plan | numbered baselines with a reason and frozen dates. The hold points for plan % are in 037, so this file no longer redefines them. Does not bump `qc_schema()`. Test: `plan.test.mjs` |
| 046 company_plan | W20 | quota and trial on the existing `company` row, enforced on new projects and new members |

Checked on top of 001–038 in PGlite, with the RLS test suite (`supabase/tests/rls.test.mjs`) as well — see the PR.
Run the checks: copy 001–038 and these files into one folder, then `MIG_DIR=<folder> node drafts.test.mjs`.

**They need Phase 0 (034–038)**, 044 too (its hold points are 037): 034 brings `harden_functions()` and the inspector / site foreman split (a site foreman has
no `dw_upload`), 036 the server-made signatures that a seal vouches for.

**Numbers** follow the order in the IT work order of 25 Dec 2569, section 7: 039 revisions, 040 drawings, 041 seals,
042 notices, 043 notifications, 044 plan, 045 chat/features, 046 company plan, 047 retention. The policy consents were
033 there; 033 has since been used for chat photos, so they are 048. The columns of the drawing-set import belong in 040.
`qc_schema()` only ever goes up, so 048 may be run before the others — but `deploy.sh` compares that number with the
newest file, so after 048 it no longer notices a missing 040–047. When a file is moved, give it a date that sorts it after
the newest migration.
