import { useState } from "react";
import { buildIcs } from "../../amplify/shared/hill";
import { client, firstError, isOwner, type HillEvent, type Profile, type Rsvp } from "../lib/client";
import { buildGoogleCalendarUrl, capitalise, fmtTime, isLive, placeLabel, tagStyle, whenLabel } from "../lib/format";
import { useRsvpToggle } from "../lib/rsvp";
import { Modal } from "./Modal";
import { useToast } from "./Toast";

const REASONS = [
  { id: "SPAM", label: "Spam" },
  { id: "INAPPROPRIATE", label: "Inappropriate" },
  { id: "UNSAFE", label: "Unsafe" },
  { id: "OTHER", label: "Something else" },
] as const;

export function EventDetail({
  event,
  rsvps,
  profile,
  now,
  onClose,
}: {
  event: HillEvent;
  rsvps: Rsvp[];
  profile: Profile;
  now: Date;
  onClose: () => void;
}) {
  const toast = useToast();
  const rsvp = useRsvpToggle(event.id, rsvps, profile);
  const mine = isOwner(event.owner, profile.userId);
  const style = tagStyle(event.tags);
  const [reporting, setReporting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCalPrompt, setShowCalPrompt] = useState(false);

  function downloadIcs() {
    const ics = buildIcs(event, location.origin);
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "hill-event"}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Calendar file downloaded");
  }

  async function remove() {
    const { errors } = await client.models.Event.delete({ id: event.id });
    const err = firstError(errors);
    if (err) toast(`Couldn't delete: ${err}`);
    else {
      toast("Post deleted");
      onClose();
    }
  }

  return (
    <Modal onClose={onClose} label={event.title}>
      <div className="detail-visual" style={{ background: style.tone }}>
        <span className="event-emoji">{style.emoji}</span>
        <span className={`status-badge ${isLive(event, now) ? "live" : ""}`}>
          {isLive(event, now) && <i />}
          {event.kind === "HANGOUT" ? "HANGOUT" : "EVENT"}
        </span>
      </div>
      <h2 className="detail-title">{event.title}</h2>
      <ul className="detail-facts">
        <li>
          <span>◷</span> {isLive(event, now) ? whenLabel(event, now) : `${whenLabel(event, now)} – ${fmtTime(event.endsAt)}`}
        </li>
        <li>
          <span>⌖</span> {placeLabel(event)}
        </li>
        <li>
          <span>☺</span> Hosted by {event.hostName}
          {mine ? " (you)" : ""}
        </li>
        {event.visibility === "BUILDING" && (
          <li>
            <span>🏠</span> <span className="visibility-badge">Building only</span>
          </li>
        )}
      </ul>
      {event.description && <p className="detail-description">{event.description}</p>}
      <div className="tag-row">
        {(event.tags ?? []).filter(Boolean).map((t) => (
          <span key={t} className="tag">
            {tagStyle([t]).emoji} {capitalise(t!)}
          </span>
        ))}
      </div>

      <div className="detail-actions">
        <button
          className={`primary-button ${rsvp.going ? "done" : ""}`}
          disabled={rsvp.busy}
          onClick={async () => {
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
          {rsvp.going ? "✓ You're in · tap to undo" : "I'm in"}
        </button>
        <button className="secondary-button" onClick={downloadIcs}>
          Save to calendar
        </button>
      </div>
      {showCalPrompt && (
        <div className="gcal-prompt">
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
      <p className="muted small">{rsvp.count === 1 ? "1 person is going" : `${rsvp.count} people are going`}</p>

      {mine && rsvps.length > 0 && (
        <section className="attendees">
          <h3>Who's coming</h3>
          <ul>
            {rsvps.map((r) => (
              <li key={r.userId}>{r.displayName}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="detail-footer">
        {mine ? (
          confirmDelete ? (
            <span>
              Delete this post?{" "}
              <button className="link-button danger" onClick={remove}>
                Yes, delete
              </button>{" "}
              <button className="link-button" onClick={() => setConfirmDelete(false)}>
                Keep it
              </button>
            </span>
          ) : (
            <button className="link-button danger" onClick={() => setConfirmDelete(true)}>
              Delete post
            </button>
          )
        ) : reporting ? (
          <ReportForm eventId={event.id} reporterId={profile.userId} onDone={() => setReporting(false)} />
        ) : (
          <button className="link-button" onClick={() => setReporting(true)}>
            Report this post
          </button>
        )}
      </div>
    </Modal>
  );
}

function ReportForm({ eventId, reporterId, onDone }: { eventId: string; reporterId: string; onDone: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState<(typeof REASONS)[number]["id"]>("SPAM");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <form
      className="report-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        const { errors } = await client.models.Report.create({ eventId, reporterId, reason, note: note.trim() || undefined, resolved: false });
        setSending(false);
        const err = firstError(errors);
        toast(err ? `Couldn't send report: ${err}` : "Thanks. A moderator will take a look.");
        if (!err) onDone();
      }}
    >
      <select value={reason} onChange={(e) => setReason(e.target.value as typeof reason)} aria-label="Reason">
        {REASONS.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}
          </option>
        ))}
      </select>
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Anything to add? (optional)" aria-label="Note" />
      <button className="secondary-button" disabled={sending}>
        Send report
      </button>
      <button type="button" className="link-button" onClick={onDone}>
        Cancel
      </button>
    </form>
  );
}
