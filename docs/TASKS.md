# rundossier Tasks

This is a current-main backlog, not a record of every historical proposal. The
items below were checked against the implementation and CI at the current main
revision; completed capabilities belong in the README and release-readiness
checklist rather than remaining open here.

## Completed capabilities

- [x] Node/TypeScript CLI, project initialization, command capture, collection,
  redaction, and Markdown/JSON/self-contained HTML reports.
- [x] JUnit XML import (`rundossier import-junit`) with parser and CLI tests.
- [x] GitHub Actions job-summary import (`rundossier import-github-summary`)
  with count validation and fixture-backed tests.
- [x] Status summary with failed-command exit status.
- [x] CI workflow validation, smoke tests, package smoke checks, and release
  workflow validation via `npm run release:check`.

## Remaining candidates (not committed plans)

- [ ] Define a concrete consumer and schema before adding SARIF validation
  metadata; no SARIF contract is currently part of the CLI or package API.
- [ ] Add zip packaging only if a supported handoff workflow requires an
  archive; current reports are emitted as ordinary files and package smoke
  validates the npm tarball, not dossier archives.
- [ ] Consider richer HTML rendering only with a defined accessibility and
  interaction requirement; current HTML intentionally presents escaped
  Markdown in a self-contained page.

These candidates are intentionally unverified product proposals, not release
blockers. Recheck this list against `src/`, README usage, and CI before treating
any item as actionable.
