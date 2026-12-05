# SAM-16 — streamlined Test-only probe operation

SAM-05 is the fixed baseline (commit 65f6330e63bf50978fcb640e120d5fd60a814b2b). All original P01–P16 acceptance criteria, fixture identities, run/entry paths and evidence remain in force. This document describes only the operation differences; use the original SAM-05-procedure.md for case inputs and expected results.

## Candidate mapping and deployment

| Manager fixture | Old SAM-05 | New SAM-16 |
| --- | --- | --- |
| M1 (1.0.0) | 0.5.0 | 0.8.0 |
| M2 (1.1.0) | 0.6.0 | 0.9.0 |
| M3 (1.2.0) | 0.7.0 | 0.10.0 |

These are Test Core versions, not stable SAM product releases. Do not install a SAM-16 candidate until its exact release has been approved, published and anonymously verified. First obtain 0.8.0 using the existing Bootstrap or the installed Core's remote selector; that single transition may still use the old slow discovery. Keep the same Bootstrap, Test root and existing runs. After a staged installation, rerun Bootstrap > Test > Run installed Core to confirm. Never use Official or real data.

## New dashboard

Choose Start P01 (if no run), Choose case, or Open existing run. An existing single run for a selected case is reused; when multiple runs exist, explicitly select the desired run or create another. The active run is a disposable local UI pointer, not evidence or application state. It persists across the improved manager variants, and the old manager ignores it. An invalid/missing pointer can be reselected; it never deletes a run.

The title/message shows manager version, case, run ID and available local A/B fixture-file status. File status is NOT evidence of registration in the Scriptable selector or a live Widget. The dashboard shows case-relevant actions. Install/update A or B initially uses fixture 0.1.0 with one action; if state/program exists, explicitly choose a fixture version. Run local diagnostic fixtures, Run synthetic comparison and Show / copy evidence are shown where relevant. Operations return to the same dashboard rather than terminating the Core. Next/Previous case reuses or creates that separate case's run. Cancel closes the dashboard; new runs remain separate. Actual errors stop the affected operation and preserve the run.

The standalone fixture App and Widget code is unchanged from the fixed baseline; conduct actual entry, Widget, action, offline and timing tests using the original case instructions. For P06 explicitly confirm Temporarily remove Test manager Core and exit, then run A/B independently, recover exactly the previously approved Test Core through Bootstrap, and reenter. For P14 use M1 0.8.0, verify B unavailable, install A; stage M2 0.9.0 and reenter, verify B is absent then install B; stage M3 0.10.0 and reenter, verify A unavailable for new install but its installed entry/data remain. Record all transition approvals and evidence. For P15 retain/clear/cleanup use explicit confirmation, cancel first when required, preserve evidence. No destructive actions are automatically performed on case change or manager update.

## Version selection

SAM version ↑ / ↓ opens a metadata-only catalog page (10 Release entries). The installed version is shown, and, if on the page, starts as the target. Use ↑ Newer / ↓ Older to move among the numeric SemVer candidates in that page. Next/Previous page is explicit; no full history scan or preloading every manifest. If the installed version is not in the loaded page, the UI explicitly says so; browse pages only as needed. Use the exact target to fetch fresh release details and verify the selected manifest, then review and approve the exact asset. Only then is its Core downloaded, validated and staged. Cancel before target selection downloads neither asset; cancel approval after manifest verification downloads no Core. Reinstall current targets the exact installed release/asset identity and does not traverse historical pages (the UI picker already fetched one page). A same-version normal selection is a no-op after verification. No automatic checks at dashboard startup. Existing trust, schema, channel, asset, hash, size, compile and transaction guards remain. Changed or unavailable metadata fails safely.

The numeric ordering is page-local; GitHub's API page ordering is publication/creation dependent, so global adjacency/latest across arbitrarily out-of-order history is NOT established. The catalog is bounded and rejects invalid tags/assets; it does not verify compatibility until target selection. Pagination can shift remotely; the chosen identity is rechecked, not trusted from cache. Initial Bootstrap discovery itself is unchanged. No claimed mobile latency or interaction compatibility beyond actual phone evidence.

## Evidence and handoff

Run scripts/build_sam16.py and the read-only regression workflow. The build copies the SAM-05 fixture implementation and original transaction engine from the fixed commit; new code is in src/probe/sam16-dashboard.js. The regression runs baseline Bootstrap/updates/probes, the same probe suite against new variants and SAM-16 specific tests. It tests 1/10/20/100 candidate catalogs, page navigation, cancel, exact selection, rejection, interrupted transaction, and dashboard/old-run compatibility with mock FileManager/HTTP. It is not P01–P16 mobile acceptance.

Keep all original screenshots and JSON evidence. Resume SAM-06 without repeating unaffected tests; label actual Core version, manager, case and run in evidence. Recheck improved dashboard and remote version transition on phone. Record negative/unknown results, no fake PASS. Do not delete prior releases, change Bootstrap, assume atomicity or treat synthetic fixture data as production readiness.
