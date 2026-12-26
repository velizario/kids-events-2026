# Tasks

## 1. Protective headers

### Task 1.1: Answers of the Worker

- [x] 1.1 In `tests/site.test.ts`, first let the test of all kinds of answers expect both headers (scenario "Pages and data"), then set them in `workers/app.ts`, also on the redirect to HTTPS. Name them in `docs/architecture.md`. Verify with `npm test -- tests/site.test.ts` and the tests of the local inbox. Commit: `NOKEY: Forbid frames and type guessing in the Worker's answers`

### Task 1.2: Built files

- [x] 1.2 In `tests/built/built-site.test.ts`, first add a test that a script, a style file, the icon and the redirect to HTTPS have both headers (scenarios "The site's own files" and "Address without encryption"), then add them to `public/_headers`. Verify with `npm run verify:built`. Commit: `NOKEY: Forbid frames and type guessing for the built files`

### Task 1.3: Final check

- [ ] 1.3 Run lint, typecheck and `openspec validate --all --strict`; the pipeline of the pull request runs the full verify command and the slow suites. Commit: `NOKEY: Finish the protective headers`
