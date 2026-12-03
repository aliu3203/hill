// Posts a set of sample events, timed relative to now, so a fresh backend has
// something on the map for a demo. Each title starts with "[Sample]".
//
//   HILL_TEST_EMAIL=... HILL_TEST_PASSWORD=... npx tsx scripts/seed.ts
//   HILL_TEST_EMAIL=... HILL_TEST_PASSWORD=... npx tsx scripts/seed.ts --clean   (deletes them again)
//
// The account must already have a profile (sign in to the app once, or run scripts/smoke.ts).
import { readFileSync } from "node:fs";
import { Amplify } from "aws-amplify";
import { fetchAuthSession, signIn, signOut } from "aws-amplify/auth";
import { cognitoUserPoolsTokenProvider } from "aws-amplify/auth/cognito";
import { sharedInMemoryStorage } from "aws-amplify/utils";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "../amplify/data/resource";
import { dedupeKey, expiresAtFor, laLocalToUtcIso, utcToLaLocal } from "../amplify/shared/hill";

const outputs = JSON.parse(readFileSync(new URL("../amplify_outputs.json", import.meta.url), "utf8"));
Amplify.configure(outputs);
cognitoUserPoolsTokenProvider.setKeyValueStorage(sharedInMemoryStorage);
const client = generateClient<Schema>();

const PREFIX = "[Sample] ";
const MIN = 60_000;
const HOUR = 60 * MIN;

// Today's date in LA at a given wall-clock time, pushed a day later if already past.
function laAt(hhmm: string, dayOffset = 0): Date {
  const today = utcToLaLocal(new Date(Date.now() + dayOffset * 24 * HOUR).toISOString()).slice(0, 10);
  return new Date(laLocalToUtcIso(`${today}T${hhmm}`));
}
function nextAt(hhmm: string): Date {
  const d = laAt(hhmm);
  return d.getTime() > Date.now() ? d : laAt(hhmm, 1);
}

interface Sample {
  kind: "EVENT" | "HANGOUT";
  title: string;
  host: string;
  placeId: string;
  placeDetail?: string;
  start: Date;
  hours: number;
  tags: string[];
  description?: string;
}

function samples(): Sample[] {
  const now = Date.now();
  return [
    { kind: "HANGOUT", title: "Boba run, come along", host: "Maya", placeId: "rieber-hall", placeDetail: "Lobby", start: new Date(now - 20 * MIN), hours: 2, tags: ["food"], description: "Walking to Westwood for boba, meet in the lobby." },
    { kind: "HANGOUT", title: "Study grind before finals", host: "Dev", placeId: "the-study-at-hedrick", start: new Date(now + 45 * MIN), hours: 2, tags: ["study"], description: "Big table by the window. Bring snacks." },
    { kind: "EVENT", title: "Hill Game Night", host: "Hedrick Hall Council", placeId: "covel-commons", placeDetail: "Grand Horizon Room", start: nextAt("20:00"), hours: 2.5, tags: ["gaming", "food"], description: "Board games, Smash and Mario Kart. Free pizza and boba for the first 50." },
    { kind: "EVENT", title: "Sunset yoga + smoothies", host: "Bruin Wellness", placeId: "sunset-canyon-rec", start: laAt("16:30", 1), hours: 1, tags: ["wellness", "outdoors"], description: "All levels, mats provided." },
    { kind: "EVENT", title: "Open mic night", host: "De Neve RAs", placeId: "de-neve-plaza", placeDetail: "Courtyard", start: laAt("19:30", 2), hours: 2, tags: ["music", "arts"], description: "Sign up at the door to perform, or just come listen." },
    { kind: "HANGOUT", title: "Pickup basketball", host: "Jordan", placeId: "sunset-canyon-rec", placeDetail: "Outdoor courts", start: laAt("15:00", 3), hours: 2, tags: ["sports"] },
    { kind: "EVENT", title: "Resume roast + bagels", host: "Career Center Peers", placeId: "carnesale-commons", start: laAt("12:00", 4), hours: 1.5, tags: ["career", "food"], description: "Bring a printed resume. Peer advisors give quick feedback." },
  ];
}

async function main() {
  const email = process.env.HILL_TEST_EMAIL;
  const password = process.env.HILL_TEST_PASSWORD;
  if (!email || !password) throw new Error("Set HILL_TEST_EMAIL and HILL_TEST_PASSWORD");
  await signIn({ username: email, password });
  const userId = (await fetchAuthSession()).userSub!;
  const { data: profile } = await client.models.UserProfile.get({ userId });
  if (!profile) throw new Error("This account has no profile yet: sign in to the app once first.");

  const existing = await client.models.Event.list({ filter: { title: { beginsWith: PREFIX } }, limit: 1000 });
  const mine = existing.data.filter((e) => e.owner?.split("::")[0] === userId);
  for (const e of mine) await client.models.Event.delete({ id: e.id });
  console.log(`Removed ${mine.length} earlier sample post(s).`);

  if (!process.argv.includes("--clean")) {
    for (const s of samples()) {
      const startsAt = s.start.toISOString();
      const endsAt = new Date(s.start.getTime() + s.hours * HOUR).toISOString();
      const title = PREFIX + s.title;
      const { data, errors } = await client.models.Event.create({
        kind: s.kind,
        status: "PUBLISHED",
        title,
        description: s.description,
        placeId: s.placeId,
        placeDetail: s.placeDetail,
        startsAt,
        endsAt,
        tags: s.tags,
        hostName: s.host,
        hostPlaceId: profile.homePlaceId,
        visibility: "PUBLIC",
        dedupeKey: dedupeKey(title, s.placeId, startsAt),
        expiresAt: expiresAtFor(s.kind, endsAt),
      });
      console.log(data ? `Posted ${title}` : `Failed ${title}: ${errors?.map((e) => e.message).join("; ")}`);
    }
  }
  await signOut();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
