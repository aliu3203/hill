import type { FilterState } from "../components/Filters";
import type { HillEvent, Profile } from "./client";
import { matchesTime } from "./format";

export function applyFilters(events: HillEvent[], filters: FilterState, profile: Profile, now: Date): HillEvent[] {
  const mine = new Set((profile.interests ?? []).filter(Boolean));
  return events
    .filter((e) => {
      // Building-only events are only visible to residents of the host's building.
      if (e.visibility === "BUILDING") {
        return profile.homePlaceId === e.hostPlaceId;
      }
      return true;
    })
    .filter((e) => matchesTime(e, filters.time, now))
    .filter((e) => {
      const tags = (e.tags ?? []).filter((t): t is string => !!t);
      if (filters.interest === null) return true;
      if (filters.interest === "foryou") return tags.some((t) => mine.has(t));
      return tags.includes(filters.interest);
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}
