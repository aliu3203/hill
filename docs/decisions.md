# Decisions

Decisions that change or settle something in the other spec pages. Newest first. Each entry says what was decided, why, and what would reopen it.

## 2026-12-03: Claude Haiku 4.5 for every AI feature

**Decision.** All three AI features (Snap a flyer, Ask Hill, tagging and screening) use **Claude Haiku 4.5** on Bedrock through the cross-region inference profile `global.anthropic.claude-haiku-4-5-20251001-v1:0`. The model is read from the `HILL_MODEL_ID` environment variable set in `amplify/backend.ts`, so changing it is a one-line edit.

**Why.**

- Cost. Haiku is the cheapest Claude model and the tasks are simple: read a flyer, pick events from a list, assign tags.
- Availability. The account the build is running on (a personal AWS account, not the club account) cannot yet invoke the Claude 5 models or Claude Opus 4.7 and 4.8; Bedrock answers "not available for this account". Haiku 4.5, Sonnet 4.6 and Opus 4.5 and 4.6 work. Haiku 4.5 accepts images, so it covers flyer reading.

**Supersedes** the defaults in [AI features](ai-features.md#shared-setup) (`claude-opus-5-5`, with `claude-haiku-5-5` as the lower-cost option) and settles the "Which model?" row in [open questions](build-plan.md#open-questions).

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
