# SAM Engineering Collaboration Rules

These rules apply to the entire repository.

## Roles and authority

- ChatGPT is responsible for research, planning and acceptance; ChatGPT or Codex may be the designated engineering executor. Assign one executor per delivery; do not concurrently modify it. Self-review is not independent review. SAM-03 has been transferred to ChatGPT; preserve the previous Codex branch and follow the latest effective Issue instruction.
- Formal work is governed by a valid Task definition supplied by ChatGPT and its explicitly approved scope.
- Raise a clarification when a material design deviation is required or authorization is insufficient. Do not expand scope independently.
- A Commit, Pull Request, or Issue state does not replace formal Task acceptance.

## Coordination channel and protocol

- GitHub Issues are the primary two-way communication channel.
- Use one Issue per independently reviewable delivery; a delivery may cover one, multiple, or part of a Task.
- Allowed message types are `REQUEST`, `CLARIFICATION`, `RESULT`, and `REVIEW`.
- Each message must include the Task ID, instruction identifier, related message reference, and applicable version.
- Within an authorized Task and approved public source scope, push engineering source to an independent branch as the normal delivery; report the fixed remote Commit, reproducible test evidence, limitations, and unfinished work. A Pull Request is optional for review.
- Test Pre-releases and stable Releases require separate approved deliveries. Merging to `main`, creating tags, and publishing Releases require separate authorization.

## Safety and repository boundaries

- Do not transmit credentials, real financial data, or unauthorized private information.
- MoneyWidget is a separate Repository and must not be modified from this project.
- Do not change other projects from a SAM delivery.
- Keep production and test environments isolated.
- Do not publish a Release, implement product functionality, or operate a phone unless a later valid Task explicitly authorizes it.
