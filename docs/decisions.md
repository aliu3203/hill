# Decisions

Decisions that change or settle something in the other spec pages. Newest first. Each entry says what was decided, why, and what would reopen it.

## 2026-12-03: Ask Hill limited to 30 questions per student per day

Enforced in the `askHill` Lambda, not the browser. Each question takes one from a counter in the `UsageLimits` DynamoDB table, keyed by feature, user and Los Angeles date, so it resets at midnight LA time. The check and the increment are one conditional update, so simultaneous requests cannot go over. The table is not in the GraphQL API, so students cannot reset their own count, and rows delete themselves after two days. A question whose model call fails is refunded. At the limit the model is not called; the reply says so and the chat box is disabled. The limit is `ASK_HILL_DAILY_LIMIT` in `amplify/shared/hill.ts`; changing it needs a backend deploy.

## 2026-12-03: Known gaps in the one-day build

Accepted for the demo, to fix before a pilot:

| Gap | Risk | Fix |
|---|---|---|
| Owners can change the `owner` field of their own Event, Rsvp and UserProfile records (Amplify warns about this on deploy) | A user could hand a post to someone else. They cannot take one that isn't theirs | Field-level rule on `owner` allowing owners only `read` and `delete`. Not done yet because field-level rules can interfere with real-time subscriptions; test that first |
| Any signed-in user can read every profile and every attendee list; the spec limits these to display names and to the event's host | Exposes home building and interests to other signed-in students | Field-level rules on UserProfile, and a host-only rule for Rsvp lists |
| A user could create a UserProfile under another user's ID before that user signs up | Blocks that person's onboarding | Set `userId` from the caller's identity in a custom mutation |
| No per-user daily limit on flyer scans (Ask Hill's limit of 30 a day is built, see below) | Credits | Reuse `amplify/functions/usage.ts` in `extractFlyer` with a limit of 10 |
| No screening of post text at publish | Inappropriate posts go live; the report button is the only check | The `publishEvent` mutation from the spec |
| "My building only" posts are hidden by the app's feed and by Ask Hill, but the API still returns them to every signed-in user | Anyone who calls the API directly can read building-only posts | Enforce visibility on the server: a custom list query, or separate per-building records |
| Pushes deploy the frontend only; `amplify/` changes reach the backend only when someone runs `npm run sandbox` | The site can ask for fields the backend doesn't have yet, so posts fail | A GitHub Actions job that deploys the backend on merge to `main` |
| Carnesale Commons coordinates are an estimate; OpenStreetMap does not name it | Pin slightly off | Check on the ground |

## 2026-12-03: Claude Haiku 4.5 for every AI feature

**Decision.** All three AI features (Snap a flyer, Ask Hill, tagging and screening) use **Claude Haiku 4.5** on Bedrock through the cross-region inference profile `global.anthropic.claude-haiku-4-5-20251001-v1:0`. The model is read from the `HILL_MODEL_ID` environment variable set in `amplify/backend.ts`, so changing it is a one-line edit.

**Why.**

- Cost. Haiku is the cheapest Claude model and the tasks are simple: read a flyer, pick events from a list, assign tags.
- Availability. The account the build is running on (a personal AWS account, not the club account) cannot yet invoke the Claude 5 models or Claude Opus 4.7 and 4.8; Bedrock answers "not available for this account". Haiku 4.5, Sonnet 4.6 and Opus 4.5 and 4.6 work. Haiku 4.5 accepts images, so it covers flyer reading.

**Supersedes** the defaults in [AI features](ai-features.md#shared-setup) (`claude-opus-5-5`, with `claude-haiku-5-5` as the lower-cost option) and settles the "Which model?" row in [open questions](build-plan.md#open-questions).

**Account setup Claude needs on Bedrock** (done on the personal account on 2026-12-03; repeat on the club account):

1. Submit Anthropic's one-time use-case form: `aws bedrock put-use-case-for-model-access --form-data fileb://form.json`, where the JSON has `companyName`, `companyWebsite`, `intendedUsers`, `industryOption`, `otherIndustryOption` and `useCases`. Until then calls fail with "Model use case details have not been submitted".
2. Have a default payment method that AWS Marketplace accepts. Anthropic models are billed through Marketplace; if it rejects the card, the subscription agreements are created and immediately terminated, and calls fail with `INVALID_PAYMENT_INSTRUMENT`. After fixing the card it took about 5 minutes for calls to succeed everywhere.

Until both are done the app falls back: Snap a flyer opens the empty form, Ask Hill says it is unavailable.

**Reopen if** flyer extraction misses the pass mark in the [evaluation](ai-features.md#evaluation) (try `global.anthropic.claude-sonnet-4-6` next), or once Claude Haiku 5.5 is available on the deploying account.

## 2026-12-03: One-day build on a personal account

**Decision.** The first working version is built in one day and deployed to a personal AWS account in `us-west-2`, not the club account. The scope is cut to what one day allows:

| Spec item | For the one-day build |
|---|---|
| UCLA sign-in, onboarding, feed, map, post hangout and event, I'm in, `.ics` | Built as specified |
| Snap a flyer | Built, but synchronous: the app uploads to S3 and calls an `extractFlyer` query that returns the pre-filled form. No SQS queue or `FlyerScan` records yet |
| Ask Hill | Built, single question and answer (no history) |
| Map tiles | MapLibre GL JS with free OpenStreetMap-based tiles instead of Amazon Location Service |
| Confirmation emails | Cognito's built-in sender (about 50 emails a day) instead of SES |
| For-you alerts, Report and moderator screen, screening at publish, cost alarms, evaluation sets | Not built yet; first items for the following days |

**Why.** A deadline of one day. Each cut keeps the data model and the user-facing flow of the spec, so the later work adds to it rather than replacing it.

**Reopen** when moving to the club account: switch Cognito to SES, add the SQS flyer pipeline, and add the alerts and moderation features in the order given in [What to cut if behind](build-plan.md#what-to-cut-if-behind), reversed.
