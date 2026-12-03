// Constants and pure helpers shared by the Lambdas and the React app.
// Keep this file free of Node- or browser-only APIs so both sides can import it.

export const INTERESTS = [
  "food",
  "gaming",
  "music",
  "sports",
  "study",
  "arts",
  "outdoors",
  "faith",
  "career",
  "culture",
  "wellness",
  "parties",
] as const;
export type Interest = (typeof INTERESTS)[number];

export type PlaceKind = "RESIDENCE" | "DINING" | "COMMONS" | "OUTDOOR" | "REC";

export interface Place {
  id: string;
  name: string;
  aliases: string[];
  lat: number;
  lng: number;
  kind: PlaceKind;
}

// Starting list from docs/data-and-api.md. Coordinates come from OpenStreetMap
// (Nominatim, checked 2026-12-03), except Carnesale Commons, which OpenStreetMap
// does not name: that one is an estimate to confirm on the ground.
export const PLACES: Place[] = [
  { id: "rieber-hall", name: "Rieber Hall", aliases: ["Rieber", "Rieber lobby"], lat: 34.0720, lng: -118.4516, kind: "RESIDENCE" },
  { id: "rieber-terrace", name: "Rieber Terrace", aliases: ["RT"], lat: 34.0726, lng: -118.4523, kind: "RESIDENCE" },
  { id: "rieber-vista", name: "Rieber Vista", aliases: ["RV"], lat: 34.0719, lng: -118.4521, kind: "RESIDENCE" },
  { id: "hedrick-hall", name: "Hedrick Hall", aliases: ["Hedrick"], lat: 34.0733, lng: -118.4523, kind: "RESIDENCE" },
  { id: "hedrick-summit", name: "Hedrick Summit", aliases: ["Summit"], lat: 34.0740, lng: -118.4526, kind: "RESIDENCE" },
  { id: "sproul-hall", name: "Sproul Hall", aliases: ["Sproul"], lat: 34.0721, lng: -118.4500, kind: "RESIDENCE" },
  { id: "sproul-cove", name: "Sproul Cove", aliases: ["Cove"], lat: 34.0716, lng: -118.4509, kind: "RESIDENCE" },
  { id: "sproul-landing", name: "Sproul Landing", aliases: ["Landing"], lat: 34.0715, lng: -118.4503, kind: "RESIDENCE" },
  { id: "dykstra-hall", name: "Dykstra Hall", aliases: ["Dykstra"], lat: 34.0700, lng: -118.4501, kind: "RESIDENCE" },
  { id: "de-neve-plaza", name: "De Neve Plaza", aliases: ["De Neve", "DN"], lat: 34.0708, lng: -118.4502, kind: "RESIDENCE" },
  { id: "sunset-village", name: "Sunset Village", aliases: ["Sunvill", "Sunset"], lat: 34.0737, lng: -118.4505, kind: "RESIDENCE" },
  { id: "saxon-suites", name: "Saxon Suites", aliases: ["Saxon"], lat: 34.0718, lng: -118.4529, kind: "RESIDENCE" },
  { id: "hitch-suites", name: "Hitch Suites", aliases: ["Hitch"], lat: 34.0733, lng: -118.4539, kind: "RESIDENCE" },
  { id: "olympic-hall", name: "Olympic Hall", aliases: ["Olympic"], lat: 34.0725, lng: -118.4534, kind: "RESIDENCE" },
  { id: "centennial-hall", name: "Centennial Hall", aliases: ["Centennial"], lat: 34.0729, lng: -118.4538, kind: "RESIDENCE" },
  { id: "covel-commons", name: "Covel Commons", aliases: ["Covel"], lat: 34.0730, lng: -118.4500, kind: "COMMONS" },
  { id: "carnesale-commons", name: "Carnesale Commons", aliases: ["Carnesale"], lat: 34.0727, lng: -118.4532, kind: "COMMONS" },
  { id: "bruin-plate", name: "Bruin Plate", aliases: ["BPlate", "B-Plate"], lat: 34.0718, lng: -118.4498, kind: "DINING" },
  { id: "epicuria", name: "Epicuria at Covel", aliases: ["Epicuria", "Epic"], lat: 34.0731, lng: -118.4499, kind: "DINING" },
  { id: "the-study-at-hedrick", name: "The Study at Hedrick", aliases: ["The Study", "Study"], lat: 34.0732, lng: -118.4523, kind: "DINING" },
  { id: "rendezvous", name: "Rendezvous", aliases: ["Rende", "Rendez"], lat: 34.0726, lng: -118.4519, kind: "DINING" },
  { id: "sunset-canyon-rec", name: "Sunset Canyon Recreation Center", aliases: ["Sunset Rec", "SCRC", "Sunset Canyon"], lat: 34.0748, lng: -118.4523, kind: "REC" },
];

export const PLACE_IDS = PLACES.map((p) => p.id);

export function placeById(id: string | null | undefined): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

export const HILL_CENTER = { lat: 34.0724, lng: -118.4515 };

// ---------------------------------------------------------------------------
// Times. Stored in UTC, always shown in Los Angeles time (docs/data-and-api.md#times).

export const HILL_TZ = "America/Los_Angeles";

const HOUR = 60 * 60 * 1000;
export const HANGOUT_LENGTH_MS = 2 * HOUR;

function zoneParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}

// Minutes the zone is ahead of UTC at the given instant (LA: -480 or -420).
export function zoneOffsetMinutes(date: Date, timeZone = HILL_TZ): number {
  const p = zoneParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

// "2026-12-04T20:00" read as Los Angeles wall-clock time -> UTC ISO string.
export function laLocalToUtcIso(local: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(local.trim());
  if (!m) throw new Error(`Not a local date-time: ${local}`);
  const [, y, mo, d, h, mi, s] = m;
  const wall = Date.UTC(+y, +mo - 1, +d, +h, +mi, s ? +s : 0);
  // Two passes so times next to a daylight-saving change land correctly.
  let guess = wall - zoneOffsetMinutes(new Date(wall)) * 60000;
  guess = wall - zoneOffsetMinutes(new Date(guess)) * 60000;
  return new Date(guess).toISOString();
}

// UTC ISO -> "2026-12-04T20:00" in Los Angeles, the format of <input type="datetime-local">.
export function utcToLaLocal(iso: string): string {
  const p = zoneParts(new Date(iso), HILL_TZ);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

// "Thursday, December 3, 2026, 8:15 PM" in Los Angeles, for prompts.
// Today's date in Los Angeles as YYYY-MM-DD. Daily limits reset at LA midnight.
export function laDateKey(now = new Date()): string {
  return utcToLaLocal(now.toISOString()).slice(0, 10);
}

// Ask Hill questions each student may ask per Los Angeles day.
export const ASK_HILL_DAILY_LIMIT = 30;

export function describeLaNow(now = new Date()): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: HILL_TZ,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(now);
}

// ---------------------------------------------------------------------------
// Events

export function normaliseTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Normalised title + place + start hour (UTC), used to spot the same flyer scanned twice.
export function dedupeKey(title: string, placeId: string, startsAtIso: string): string {
  const hour = new Date(startsAtIso).toISOString().slice(0, 13);
  return `${normaliseTitle(title)}|${placeId}|${hour}`;
}

// DynamoDB TTL (epoch seconds): 24 hours after the end for hangouts, 30 days for events.
export function expiresAtFor(kind: "EVENT" | "HANGOUT", endsAtIso: string): number {
  const end = new Date(endsAtIso).getTime();
  const keep = kind === "HANGOUT" ? 24 * HOUR : 30 * 24 * HOUR;
  return Math.floor((end + keep) / 1000);
}

// ---------------------------------------------------------------------------
// Calendar files (docs/data-and-api.md#calendar-files)

export interface IcsEvent {
  id: string;
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt: string;
  placeId: string;
  placeDetail?: string | null;
}

function icsStamp(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Lines longer than 75 octets must be folded (RFC 5545 3.1).
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n");
}

export function buildIcs(event: IcsEvent, appUrl: string, now = new Date()): string {
  const place = placeById(event.placeId);
  const location = [place?.name ?? event.placeId, event.placeDetail].filter(Boolean).join(", ");
  const link = `${appUrl.replace(/\/$/, "")}/?event=${encodeURIComponent(event.id)}`;
  const description = [event.description, `On Hill: ${link}`].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Hill//Hill events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@hill`,
    `DTSTAMP:${icsStamp(now.toISOString())}`,
    `DTSTART:${icsStamp(event.startsAt)}`,
    `DTEND:${icsStamp(event.endsAt)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(description)}`,
    `LOCATION:${icsText(location)}`,
    ...(place ? [`GEO:${place.lat};${place.lng}`] : []),
    `URL:${link}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(event.title)}`,
    "TRIGGER:-PT30M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
