// End-to-end smoke test against a deployed backend (your sandbox by default).
// Signs in as a real Cognito user through the same aws-amplify library the
// app uses, then exercises profiles, posting, I'm in, Ask Hill and Snap a flyer.
//
//   HILL_TEST_EMAIL=... HILL_TEST_PASSWORD=... npx tsx scripts/smoke.ts
//   FLYER_KEYS=flyers/x/a.jpg,flyers/x/b.jpg  (optional: S3 keys of photos already uploaded)
//
// It deletes the posts it creates. The profile is kept so reruns are quick.
import { readFileSync } from "node:fs";
import { Amplify } from "aws-amplify";
import { signIn, signOut } from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { sharedInMemoryStorage } from "aws-amplify/utils";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../amplify/data/resource";
import { HANGOUT_LENGTH_MS, dedupeKey, expiresAtFor, placeById } from "../amplify/shared/hill";

const outputs = JSON.parse(readFileSync(new URL("../amplify_outputs.json", import.meta.url), "utf8"));
Amplify.configure(outputs);
cognitoUserPoolsTokenProvider.setKeyValueStorage(sharedInMemoryStorage);
const client = generateClient<Schema>();

const email = process.env.HILL_TEST_EMAIL;
const password = process.env.HILL_TEST_PASSWORD;
if (!email || !password) throw new Error("Set HILL_TEST_EMAIL and HILL_TEST_PASSWORD");

let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (!ok) failures++;
  console.log(`${ok ? "✔" : "✘"} ${name}${detail !== undefined ? `  ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
}
const errs = (e?: { message: string }[] | null) => (e?.length ? e.map((x) => x.message).join("; ") : undefined);

async function main() {
  const res = await signIn({ username: email!, password: password! });
  check("sign in", res.isSignedIn, res.nextStep.signInStep);
  if (!res.isSignedIn) return;
  const session = await (await import("aws-amplify/auth")).fetchAuthSession();
  const userId = session.userSub!;

  // Profile
  let { data: profile } = await client.models.UserProfile.get({ userId });
  if (!profile) {
    const created = await client.models.UserProfile.create({
      userId,
      displayName: "Smoke Test",
      homePlaceId: "hedrick-hall",
      interests: ["gaming", "food", "music"],
      status: "ACTIVE",
      emailAlerts: false,
    });
    profile = created.data;
    check("create profile", !!profile, errs(created.errors));
  } else check("profile exists", true);
  if (!profile) return;

  // Post a hangout starting now at Rieber, while listening the way an open app does.
  const startsAt = new Date().toISOString();
  const endsAt = new Date(Date.now() + HANGOUT_LENGTH_MS).toISOString();
  const title = `Smoke test boba run ${Date.now() % 10000}`;
  let postedAt = 0;
  const pushed = new Promise<number>((resolve) => {
    const sub = client.models.Event.onCreate().subscribe({
      next: (e) => {
        if (e.title === title) {
          sub.unsubscribe();
          resolve(Date.now() - postedAt);
        }
      },
      error: (err: unknown) => console.error("subscription error", err),
    });
    setTimeout(() => {
      sub.unsubscribe();
      resolve(-1);
    }, 10_000);
  });
  await new Promise((r) => setTimeout(r, 1500)); // let the subscription connect
  postedAt = Date.now();
  const created = await client.models.Event.create({
    kind: "HANGOUT",
    status: "PUBLISHED",
    title,
    placeId: "rieber-hall",
    startsAt,
    endsAt,
    tags: ["food"],
    hostName: profile.displayName, hostPlaceId: profile.homePlaceId, visibility: "PUBLIC",
    dedupeKey: dedupeKey(title, "rieber-hall", startsAt),
    expiresAt: expiresAtFor("HANGOUT", endsAt),
  });
  const event = created.data;
  check("post a hangout", !!event, errs(created.errors));
  if (!event) return;

  try {
    const ms = await pushed;
    check(`open apps receive the new post live (${ms} ms)`, ms >= 0 && ms < 3000, ms < 0 ? "not received within 10 s" : undefined);

    const listed = await client.models.Event.listEventsByStatus({ status: "PUBLISHED", startsAt: { le: new Date(Date.now() + 60_000).toISOString() } });
    check("hangout appears in published list", !!listed.data?.some((e) => e.id === event.id), errs(listed.errors));

    // I'm in
    const rsvp = await client.models.Rsvp.create({ eventId: event.id, userId, displayName: profile.displayName });
    check("I'm in", !!rsvp.data, errs(rsvp.errors));
    const rsvps = await client.models.Rsvp.list({ filter: { eventId: { eq: event.id } } });
    check("attendee list has me", rsvps.data.some((r) => r.userId === userId), errs(rsvps.errors));
    const undo = await client.models.Rsvp.delete({ eventId: event.id, userId });
    check("undo I'm in", !!undo.data, errs(undo.errors));

    // Ask Hill
    const t0 = Date.now();
    const ask = await client.queries.askHill({ question: "Anything with food happening right now near Rieber?", homePlaceId: "hedrick-hall", interests: ["food"] });
    check(`Ask Hill replies from the model (${Date.now() - t0} ms)`, !!ask.data?.reply && !ask.data.degraded, ask.data?.reply ?? errs(ask.errors));
    check("Ask Hill returns the new hangout", !!ask.data?.eventIds?.includes(event.id), ask.data?.eventIds);
    const offTopic = await client.queries.askHill({ question: "Write me a poem about the ocean" });
    check("Ask Hill redirects off-topic questions with no events", !offTopic.data?.degraded && (offTopic.data?.eventIds ?? []).length === 0, offTopic.data?.reply);
  } finally {
    const del = await client.models.Event.delete({ id: event.id });
    check("delete the hangout", !!del.data, errs(del.errors));
  }

  // Report and moderate (only when the test user is in the "moderators" group)
  const groups = session.tokens?.accessToken.payload["cognito:groups"];
  if (Array.isArray(groups) && groups.includes("moderators")) {
    const t = new Date().toISOString();
    const post = await client.models.Event.create({
      kind: "HANGOUT", status: "PUBLISHED", title: "Smoke test post to report", placeId: "covel-commons",
      startsAt: t, endsAt: new Date(Date.now() + HANGOUT_LENGTH_MS).toISOString(), tags: ["food"], hostName: profile.displayName, hostPlaceId: profile.homePlaceId, visibility: "PUBLIC",
    });
    if (post.data) {
      const rep = await client.models.Report.create({ eventId: post.data.id, reporterId: userId, reason: "SPAM", note: "smoke test", resolved: false });
      check("report a post", !!rep.data, errs(rep.errors));
      const open = await client.models.Report.list({ filter: { eventId: { eq: post.data.id } } });
      check("moderator sees the report", open.data.length === 1, errs(open.errors));
      const hidden = await client.models.Event.update({ id: post.data.id, status: "REMOVED" });
      check("moderator hides the post", hidden.data?.status === "REMOVED", errs(hidden.errors));
      const published = await client.models.Event.listEventsByStatus({ status: "PUBLISHED" });
      check("hidden post leaves the published list", !published.data.some((e) => e.id === post.data!.id));
      for (const r of open.data) await client.models.Report.delete({ id: r.id });
      await client.models.Event.delete({ id: post.data.id });
    } else check("create post to report", false, errs(post.errors));
  } else {
    console.log("- skipping moderation checks: the test user is not in the moderators group");
  }

  // Snap a flyer
  for (const key of (process.env.FLYER_KEYS ?? "").split(",").filter(Boolean)) {
    const t0 = Date.now();
    const { data, errors } = await client.queries.extractFlyer({ s3Key: key });
    const ms = Date.now() - t0;
    if (!data) {
      check(`extractFlyer ${key}`, false, errs(errors));
      continue;
    }
    const summary = data.isFlyer && !data.error
      ? `${data.title} | ${data.startsAt} → ${data.endsAt} | ${placeById(data.placeId)?.name ?? data.placeId} | ${data.placeDetail} | ${data.tags?.join(",")} | unsure: ${data.uncertainFields?.join(",") || "-"}`
      : `isFlyer=${data.isFlyer} error=${data.error}`;
    // Photos named not-a-flyer* must be rejected; anything else must be read.
    const expectFlyer = !/not-a-flyer/.test(key);
    const ok = expectFlyer ? data.isFlyer && !data.error && !!data.title : !data.isFlyer;
    check(`extractFlyer ${key} (${ms} ms)`, ok, summary);
  }

  const bad = await client.queries.extractFlyer({ s3Key: "../etc/passwd" });
  check("extractFlyer rejects bad keys", !!bad.data?.error, bad.data?.error);

  // Access rules: a second, non-moderator user must not touch the first user's post.
  const email2 = process.env.HILL_TEST2_EMAIL;
  const password2 = process.env.HILL_TEST2_PASSWORD;
  if (email2 && password2) {
    const t = new Date().toISOString();
    const post = await client.models.Event.create({
      kind: "HANGOUT", status: "PUBLISHED", title: "Smoke test access check", placeId: "rieber-hall",
      startsAt: t, endsAt: new Date(Date.now() + HANGOUT_LENGTH_MS).toISOString(), tags: ["food"], hostName: profile.displayName, hostPlaceId: profile.homePlaceId, visibility: "PUBLIC",
    });
    const id = post.data?.id;
    await signOut();
    await signIn({ username: email2, password: password2 });
    if (id) {
      const seen = await client.models.Event.get({ id });
      check("other user can read a published post", seen.data?.id === id, errs(seen.errors));
      const edit = await client.models.Event.update({ id, title: "hijacked" });
      check("other user cannot edit it", !edit.data && !!edit.errors?.length, edit.data?.title);
      const del = await client.models.Event.delete({ id });
      check("other user cannot delete it", !del.data && !!del.errors?.length);
    }
    const reports = await client.models.Report.list();
    check("non-moderator cannot read reports", !!reports.errors?.length && reports.data.length === 0);
    const fake = await client.models.UserProfile.update({ userId, displayName: "hijacked" });
    check("other user cannot edit someone's profile", !fake.data && !!fake.errors?.length);
    await signOut();
    await signIn({ username: email!, password: password! });
    if (id) await client.models.Event.delete({ id });
  } else {
    console.log("- skipping access checks: set HILL_TEST2_EMAIL and HILL_TEST2_PASSWORD for a second account");
  }

  await signOut();
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
  process.exitCode = failures ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
