import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { isLive, placeLabel, tagStyle, whenLabel } from "../lib/format";
import { useRsvpToggle } from "../lib/rsvp";
import { useToast } from "./Toast";

export function EventCard({
  event,
  rsvps,
  profile,
  now,
  onOpen,
  compact,
}: {
  event: HillEvent;
  rsvps: Rsvp[];
  profile: Profile;
  now: Date;
  onOpen: (e: HillEvent) => void;
  compact?: boolean;
}) {
  const style = tagStyle(event.tags);
  const live = isLive(event, now);
  const rsvp = useRsvpToggle(event.id, rsvps, profile);
  const toast = useToast();

  return (
    <article className={`event-card ${compact ? "compact" : ""}`} onClick={() => onOpen(event)}>
      <div className="event-visual" style={{ background: style.tone }}>
        <span className={`status-badge ${live ? "live" : ""}`}>
          {live && <i />}
          {event.kind === "HANGOUT" ? "HANGOUT" : "EVENT"}
          {live ? " · NOW" : ""}
        </span>
        <span className="event-emoji" aria-hidden="true">
          {style.emoji}
        </span>
      </div>
      <div className="event-info">
        <h3>{event.title}</h3>
        <div className="event-meta">
          <span>◷ {whenLabel(event, now)}</span>
          <span>⌖ {placeLabel(event)}</span>
        </div>
        <div className="event-footer">
          <span className="people">
            {rsvp.count > 0 ? `${rsvp.count} going` : "Be the first"} · by {event.hostName}
          </span>
          <button
            className={`im-in ${rsvp.going ? "on" : ""}`}
            aria-pressed={rsvp.going}
            disabled={rsvp.busy}
            onClick={async (e) => {
              e.stopPropagation();
              const err = await rsvp.toggle();
              if (err) toast(`Couldn't update: ${err}`);
              else if (!rsvp.going) toast("You're in! 🎉");
            }}
          >
            {rsvp.going ? "✓ I'm in" : "I'm in"}
          </button>
        </div>
      </div>
    </article>
  );
}
