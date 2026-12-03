import { HILL_TZ, laLocalToUtcIso, placeById, utcToLaLocal } from "../../amplify/shared/hill";
import type { HillEvent } from "./client";

const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: HILL_TZ, hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: HILL_TZ, weekday: "short", month: "short", day: "numeric" });
const longDayFmt = new Intl.DateTimeFormat("en-US", { timeZone: HILL_TZ, weekday: "long", month: "long", day: "numeric" });
const dateKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: HILL_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export const fmtTime = (iso: string) => timeFmt.format(new Date(iso));
export const fmtLongDay = (d: Date) => longDayFmt.format(d);
const dateKey = (d: Date) => dateKeyFmt.format(d); // YYYY-MM-DD in LA

export function isLive(e: HillEvent, now: Date): boolean {
  const t = now.getTime();
  return Date.parse(e.startsAt) <= t && t < Date.parse(e.endsAt);
}

// "Now · until 10:00 PM", "Today · 8:00 PM", "Tomorrow · 7:30 PM", "Sat, Dec 6 · 2:00 PM"
export function whenLabel(e: HillEvent, now: Date): string {
  if (isLive(e, now)) return `Now · until ${fmtTime(e.endsAt)}`;
  const start = new Date(e.startsAt);
  const today = dateKey(now);
  const tomorrow = dateKey(new Date(now.getTime() + 24 * 3600 * 1000));
  const day = dateKey(start);
  const prefix = day === today ? "Today" : day === tomorrow ? "Tomorrow" : dayFmt.format(start);
  return `${prefix} · ${fmtTime(e.startsAt)}`;
}

export function placeLabel(e: Pick<HillEvent, "placeId" | "placeDetail">): string {
  const name = placeById(e.placeId)?.name ?? e.placeId;
  return e.placeDetail ? `${name} · ${e.placeDetail}` : name;
}

export type TimeFilter = "now" | "tonight" | "week";

// "Tonight" runs until 4am Los Angeles time.
function tonightEnd(now: Date): number {
  const local = utcToLaLocal(now.toISOString());
  const hour = Number(local.slice(11, 13));
  const base = hour < 4 ? now : new Date(now.getTime() + 24 * 3600 * 1000);
  return Date.parse(laLocalToUtcIso(`${dateKey(base)}T04:00`));
}

export function matchesTime(e: HillEvent, filter: TimeFilter, now: Date): boolean {
  const t = now.getTime();
  const start = Date.parse(e.startsAt);
  const end = Date.parse(e.endsAt);
  if (end <= t) return false;
  if (filter === "now") return start <= t;
  if (filter === "tonight") return start < tonightEnd(now);
  return start < t + 7 * 24 * 3600 * 1000;
}

const TAG_STYLE: Record<string, { emoji: string; tone: string }> = {
  food: { emoji: "🧋", tone: "#e8c8ad" },
  gaming: { emoji: "🎮", tone: "#d8d0ec" },
  music: { emoji: "🎶", tone: "#d8d0ec" },
  sports: { emoji: "🏀", tone: "#f5d1c7" },
  study: { emoji: "📚", tone: "#e4e9d0" },
  arts: { emoji: "🎨", tone: "#f3d9e6" },
  outdoors: { emoji: "🌅", tone: "#c9e5d8" },
  faith: { emoji: "🕊️", tone: "#e5e2f3" },
  career: { emoji: "💼", tone: "#dfe5ec" },
  culture: { emoji: "🌏", tone: "#f2e3c6" },
  wellness: { emoji: "🧘", tone: "#c9e5d8" },
  parties: { emoji: "🎉", tone: "#f5d1c7" },
};

export function tagStyle(tags: (string | null)[] | null | undefined) {
  const first = tags?.find((t) => t && TAG_STYLE[t]);
  return first ? TAG_STYLE[first] : { emoji: "✨", tone: "#ebe5f6" };
}

// Builds a Google Calendar "Add to Calendar" deep-link URL.
// No API key required — Google renders a pre-filled new-event form.
export function buildGoogleCalendarUrl(event: HillEvent): string {
  const { title, startsAt, endsAt, description, placeId, placeDetail } = event;
  // Google Calendar wants UTC times in the format YYYYMMDDTHHmmssZ.
  const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dates = `${stamp(startsAt)}/${stamp(endsAt)}`;
  const place = placeById(placeId);
  const locationParts = [place?.name ?? placeId, placeDetail].filter(Boolean);
  const location = locationParts.join(", ");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates,
    ...(description ? { details: description } : {}),
    ...(location ? { location } : {}),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "H"
  );
}
