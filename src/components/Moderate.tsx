import { useEffect, useState } from "react";
import { client, firstError, type HillEvent } from "../lib/client";
import type { Schema } from "../../amplify/data/resource";
import { placeLabel, whenLabel } from "../lib/format";
import { useToast } from "./Toast";

type Report = Schema["Report"]["type"];

const REASON_LABEL: Record<string, string> = {
  SPAM: "Spam",
  INAPPROPRIATE: "Inappropriate",
  UNSAFE: "Unsafe",
  OTHER: "Something else",
};

// Open reports, newest first. Moderators can hide the post or dismiss the report.
export function Moderate({ now }: { now: Date }) {
  const toast = useToast();
  const [reports, setReports] = useState<Report[]>([]);
  const [events, setEvents] = useState<Record<string, HillEvent | null>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sub = client.models.Report.observeQuery().subscribe({
      next: ({ items }) => setReports(items.filter((r) => !r.resolved).sort((a, b) => b.createdAt.localeCompare(a.createdAt))),
      error: (err: unknown) => {
        console.error(err);
        setError("Couldn't load reports.");
      },
    });
    return () => sub.unsubscribe();
  }, []);

  // Reported posts may already be hidden, so fetch each one directly.
  useEffect(() => {
    const missing = [...new Set(reports.map((r) => r.eventId))].filter((id) => !(id in events));
    if (!missing.length) return;
    Promise.all(missing.map((id) => client.models.Event.get({ id }).then((r) => [id, r.data] as const))).then((pairs) =>
      setEvents((prev) => ({ ...prev, ...Object.fromEntries(pairs) })),
    );
  }, [reports, events]);

  async function resolveAll(eventId: string) {
    const open = reports.filter((r) => r.eventId === eventId);
    await Promise.all(open.map((r) => client.models.Report.update({ id: r.id, resolved: true })));
  }

  async function hide(eventId: string) {
    const { data, errors } = await client.models.Event.update({ id: eventId, status: "REMOVED" });
    const err = firstError(errors);
    if (err || !data) return toast(`Couldn't hide: ${err ?? "unknown error"}`);
    setEvents((prev) => ({ ...prev, [eventId]: data }));
    await resolveAll(eventId);
    toast("Post hidden and reports closed");
  }

  async function dismiss(eventId: string) {
    await resolveAll(eventId);
    toast("Reports dismissed");
  }

  // One card per reported post, with every open report on it.
  const byEvent = new Map<string, Report[]>();
  for (const r of reports) byEvent.set(r.eventId, [...(byEvent.get(r.eventId) ?? []), r]);

  return (
    <div className="me">
      <div>
        <h1 className="page-title">Moderation</h1>
        <p className="muted">Open reports from students. Hidden posts disappear from every map and feed straight away.</p>
      </div>
      {error && <p className="banner error">{error}</p>}
      {byEvent.size === 0 && <p className="empty">No open reports. 🎉</p>}
      {[...byEvent].map(([eventId, list]) => {
        const event = events[eventId];
        return (
          <section key={eventId} className="panel report-card">
            <div className="section-heading">
              <h2>{event ? event.title : event === null ? "(deleted post)" : "Loading…"}</h2>
              <span className="tag">{list.length} {list.length === 1 ? "report" : "reports"}</span>
            </div>
            {event && (
              <p className="muted small">
                {whenLabel(event, now)} · {placeLabel(event)} · by {event.hostName} · {event.status}
              </p>
            )}
            {event?.description && <p className="detail-description">{event.description}</p>}
            <ul className="report-list">
              {list.map((r) => (
                <li key={r.id}>
                  <b>{REASON_LABEL[r.reason ?? "OTHER"]}</b>
                  {r.note ? `: ${r.note}` : ""}
                </li>
              ))}
            </ul>
            <div className="row-actions">
              {event && event.status !== "REMOVED" && (
                <button className="primary-button inline danger-button" onClick={() => hide(eventId)}>
                  Hide post
                </button>
              )}
              <button className="secondary-button" onClick={() => dismiss(eventId)}>
                {event?.status === "REMOVED" ? "Close reports" : "Dismiss"}
              </button>
            </div>
          </section>
        );
      })}
    </div>
  );
}
