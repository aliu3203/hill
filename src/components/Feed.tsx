import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { applyFilters } from "../lib/filter";
import { isLive } from "../lib/format";
import { EventCard } from "./EventCard";
import type { FilterState } from "./Filters";

export function Feed({
  events,
  rsvps,
  profile,
  now,
  filters,
  ready,
  onOpen,
  onPost,
}: {
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  filters: FilterState;
  ready: boolean;
  onOpen: (e: HillEvent) => void;
  onPost: () => void;
}) {
  if (!ready) return <div className="empty">Loading what's on…</div>;

  const shown = applyFilters(events, filters, profile, now);
  const live = shown.filter((e) => isLive(e, now));
  const later = shown.filter((e) => !isLive(e, now));

  if (!shown.length) {
    return (
      <div className="empty">
        <span className="empty-emoji">🌙</span>
        <h3>Nothing here yet.</h3>
        <p>{events.length ? "Try a wider time or a different interest." : "The Hill is quiet. Start something!"}</p>
        <button className="primary-button inline" onClick={onPost}>
          Post a hangout
        </button>
      </div>
    );
  }

  const card = (e: HillEvent) => <EventCard key={e.id} event={e} rsvps={rsvps.get(e.id) ?? []} profile={profile} now={now} onOpen={onOpen} />;

  return (
    <div className="feed" aria-live="polite">
      {live.length > 0 && (
        <section>
          <div className="section-heading">
            <div>
              <span className="live-dot" />
              <h2>Happening now</h2>
            </div>
          </div>
          <div className="event-grid">{live.map(card)}</div>
        </section>
      )}
      {later.length > 0 && (
        <section>
          <div className="section-heading">
            <h2>Coming up</h2>
            <span className="event-total">{later.length} posts</span>
          </div>
          <div className="event-grid">{later.map(card)}</div>
        </section>
      )}
    </div>
  );
}
