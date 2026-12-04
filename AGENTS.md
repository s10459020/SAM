# SAM engineering rules

Library SAM config, requirements, tasks, research and record are the authority for scope and acceptance under DTRF v1.0.

- ChatGPT or Codex may implement an authorized task; one executor per delivery. Direct repository changes do not require Issues or REQUEST/RESULT/REVIEW messages. Issues are optional for defects or cross-agent coordination.
- develop is the daily integration branch. Use short-lived branches only when justified; preserve existing history and do not force-push unknown work. main is the accepted stable source. Promote verified changes to main only within authorized scope.
- Use reproducible build and automated regression tests. Preserve fixed commit, test commands, original results, failures, limitations and candidate bytes/SHA-256 in the project RECORD or traceable repository evidence. A commit or passing CI does not replace formal task acceptance. Self-review is not independent review.
- A Test Pre-release may come from a verified develop commit; a stable Release comes from accepted main. Exact tags, releases and assets, rights and scope still require separate user approval. Keep test and official channels isolated. Never overwrite fixed published assets.
- Keep Bootstrap and Core as separate single-file deployment units. Do not change the existing Bootstrap trust/loading contract without approval. Never transmit credentials, real financial data or private material. Do not modify MoneyWidget or other projects from SAM.
- Historical issues and branches remain evidence; no new issue is required for direct engineering.
