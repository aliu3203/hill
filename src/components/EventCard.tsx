import { useState } from "react";
import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { buildGoogleCalendarUrl, isLive, placeLabel, tagStyle, whenLabel } from "../lib/format";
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
  const [showCalPrompt, setShowCalPrompt] = useState(false);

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
          {event.visibility === "BUILDING" && (
            <span className="visibility-badge">🏠 Building only</span>
          )}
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
              const wasGoing = rsvp.going;
              const err = await rsvp.toggle();
              if (err) {
                toast(`Couldn't update: ${err}`);
              } else if (!wasGoing) {
                toast("You're in! 🎉");
                setShowCalPrompt(true);
              } else {
                setShowCalPrompt(false);
              }
            }}
          >
            {rsvp.going ? "✓ I'm in" : "I'm in"}
          </button>
        </div>
        {showCalPrompt && (
          <div className="gcal-prompt" onClick={(e) => e.stopPropagation()}>
            <span>Also add to Google Calendar?</span>
            <a
              href={buildGoogleCalendarUrl(event)}
              target="_blank"
              rel="noopener noreferrer"
              className="gcal-yes"
              onClick={() => setShowCalPrompt(false)}
            >
              Add
            </a>
            <button className="gcal-no" onClick={() => setShowCalPrompt(false)}>
              No thanks
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
