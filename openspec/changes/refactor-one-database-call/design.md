# Design

## Context

`createSupabaseClient()` and `DATABASE_TIMEOUT_MS` are in `app/lib/supabase.server.ts`, `codeForLog()` and `logFailure()` in `app/lib/log.server.ts`. `askAsOrganiser()` and `askAsAdmin()` already each serve several functions of the database, and both send the access token. The client gives most failures back as an object with a code and a message; it throws only when it can't be made, for example without its address.

## Goals / Non-Goals

**Goals:** one way to call the database; a failure can't be forgotten or logged with anything unsafe; fewer lines.

**Non-Goals:** the collector and the daily checks, which run on GitHub with another client and may log messages; the sign-in service, which isn't the database.

## Decisions

### One helper, `callDatabase()`

Beside `createSupabaseClient()`:

```ts
const { data, failure } = await callDatabase(
  (client) => client.rpc("my_events"),
  { accessToken, signal },
);
if (failure) logFailure(request, { event: "my_events_not_loaded", ...failure });
```

- `failure` is null, or holds only `code`: what `codeForLog()` lets through, or undefined. So it can be spread into the log safely.
- Both options may be left out. Without `signal` the call has `DATABASE_TIMEOUT_MS` of its own. The callers in `admin.server.ts` and `review-event.tsx` pass the one that several calls share.
- It logs nothing itself: the callers log under different names, some with a run's ID instead of a request, and some failures aren't logged, such as a session that has ended.

### Four callers stay as they are

The list (`event-page.server.ts`), an event's page (`event-details.server.ts`), the health check and sending an event (`send-submission.server.ts`) log the database's message as well as its code, and existing tests expect that. The helper doesn't give the message: in all other places it could hold what somebody typed, and one spread would put it into the log. An extra option for it would remove that protection. The list's query is also run by a database test with a client of its own.

### Asking whether an organiser is the admin

`isAdmin()` uses `askAsOrganiser()`, which already sends the token and logs. The entry is called `admin_not_checked`. A session that has ended isn't logged, as for every other question of an organiser: `my_events()` gets the same answer and leads to signing in.

### An answer in an unexpected form when loading a sent event

Today that is a failure with status 503, because the row is read inside the catch. `loadReview()` keeps a small catch of its own around reading the row, so that this doesn't become another error page.

### One helper for a lost connection, `sendOrKeep()`

In `app/lib/send-or-keep.ts`. It takes the arguments of a route's `clientAction` and a function that gets the fields that were sent and returns the route's answer. It copies the request first, because sending uses it up. `keepWhatWasTyped()` uses it too, and still handles an answer that is too large (413) itself, because only the forms for events do that.

### IDs of elements

One file, `app/domain/element-ids.ts`, for those that both `app/lib/` and `app/components/` use. `app/domain/` is what both may import. The types `FreeTick` and `WrittenKind`, which `app/lib/` also takes from components, stay: they describe what a component is given.

### Grouping dates in the collectors

Each reader makes one complete event for each date, and `groupDates()` in `collector/source.ts` joins those with the same key: the first one's details, all dates in order, each once.

## Steps

Each step leaves every test green and could be released alone: the pinning tests, the helper with its callers in three commits, the lost connection, the small remains.

## Risks / Trade-offs

- [A listed site whose database address is missing or wrong answers for the file for search engines with 503 and a log entry, where it now gives an unhandled 500] → it follows from the helper's catch. Deployment checks the settings, and both mean "try again later" to a search engine.
- [Somebody calls the client directly again] → `docs/architecture.md` names the helper and the four exceptions.

## Decisions made while building

- **The report of the code review wasn't in the repository.** `docs/health/code-review.md` is neither in git nor in the working folder. Its text was taken from the record of the session that wrote it, and is still not committed. If the owner changed it afterwards, those changes are missing here.
- **`admin_not_checked` is the name of the new log entry.** If it is wrong: one word in `app/lib/admin.server.ts` and its test.
- **Six tests pin today's behaviour and were never seen failing:** four in `tests/browser/lost-connection.spec.ts`, one for a review in an unexpected form, and the whole log entry of a failed sitemap. The three tests of the changed log entries were seen failing first.
- **The pages of the admin and for deleting an account have no browser test of a lost connection.** They use the same helper with a fixed answer and keep no typed text. If wrong: the error page instead of a notice.
- **A gap that was there before and stays:** the page of an organiser's own event loads again after each step (`shouldRevalidate`). If the connection is still lost then, the error page comes instead of the notice. Changing that would change behaviour, so it needs a decision of its own.

## Personal data

None is newly stored, shown or logged. The access token goes only into the header of the call, as before. The new log entries hold a name, a request ID and a code of the database.

## Rollback plan

Revert the merge and deploy. Nothing stored changes.
