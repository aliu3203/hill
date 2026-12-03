# Hill

Everything happening on the UCLA Hill, in one app, so you can find your people.

## Where things are

| Path | What it is |
|---|---|
| [`docs/`](docs/README.md) | The specifications. Start here; they are the source of truth. Recent changes to them are in [`docs/decisions.md`](docs/decisions.md) |
| `src/` | The React frontend (Vite, TypeScript) |
| `amplify/` | The AWS backend (Amplify Gen 2): auth, data, storage, Lambda functions |
| `tests/` | Unit tests for the sign-up rule, times, and calendar files |
| [`prototype/`](prototype/README.md) | An early clickable prototype, kept as a design and code reference. Not the base for the real build |

The pitch deck is at [`docs/HillPitch.pdf`](docs/HillPitch.pdf).

## Run it

You need Node.js 22 or later, and an AWS CLI profile with permission to deploy. The scripts assume a profile named `hill` in `us-west-2`; to use another, run `npx ampx sandbox --profile <name>` instead of the npm scripts below.

```bash
npm install
aws sso login --profile hill   # when the AWS session has expired
npm run sandbox                # deploys your own backend and keeps it in sync as you edit amplify/
npm run dev                    # in a second terminal: the app on http://localhost:5173
```

`npm run sandbox` writes `amplify_outputs.json`, which tells the app where your backend lives. It is not committed: each developer and each deployed branch has its own. Use `npm run sandbox:once` to deploy once without watching, and `npm run sandbox:delete` to remove your sandbox from AWS.

Sign up with an `@ucla.edu` or `@g.ucla.edu` address; Cognito emails a six-digit code. To make someone a moderator, add them to the `moderators` group in the Cognito console.

## Adding or updating packages

Use npm 10, the version on the Amplify build image: `npx npm@10 install <package>`. A lockfile written by npm 11 can drop entries npm 10 needs, and then every deploy fails at `npm ci` without anything visible changing on the site. A GitHub check ("Lockfile works with npm 10") catches this on pull requests; if it fails, run `npx npm@10 install` and commit `package-lock.json`.

## Check it

```bash
npm test          # unit tests
npm run typecheck # frontend and backend
npm run build     # production build into dist/
```

## Deploy

Amplify Hosting builds from `amplify.yml`: connect this repository in the Amplify console (us-west-2), pick a branch, and each push deploys that branch's backend and frontend.

## What's built

| Feature (product spec) | State |
|---|---|
| 1 UCLA sign-in | Done. Cognito, `preSignUp` rule; emails from Cognito's built-in sender |
| 2 Onboarding | Done |
| 3 Live map | Done. MapLibre with OpenFreeMap tiles, Now / Tonight / This week and interest filters |
| 4 Feed | Done, live via AppSync subscriptions |
| 5, 6 Post a hangout or event | Done |
| 7 Snap a flyer | Done, synchronous; Claude Haiku 4.5 on Bedrock |
| 8 I'm in | Done; hosts see who's coming |
| 9 Save to calendar | Done, `.ics` with a 30-minute reminder |
| 10 Ask Hill | Done, single question and answer |
| 11 For-you alerts | Not yet. The feed has a "For you" filter |
| 12 Report and remove | Done: report button, host delete, and a Moderate tab for the `moderators` group (hide post, dismiss). Suspending users not yet |

## Smoke test and demo data

`scripts/smoke.ts` signs in as a real user and checks the deployed backend end to end: posting, live delivery, I'm in, Ask Hill, flyer reading, moderation, and that a second user cannot change someone else's post. `scripts/seed.ts` posts `[Sample]` events timed around now; `--clean` removes them. Each script's header says which environment variables it needs.

See [`docs/decisions.md`](docs/decisions.md) for why each cut was made.
