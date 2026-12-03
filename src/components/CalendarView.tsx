import { useMemo, useState } from "react";
import { HILL_TZ } from "../../amplify/shared/hill";
import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { isLive, placeLabel, tagStyle } from "../lib/format";
import { EventCard } from "./EventCard";

// ---------------------------------------------------------------------------
// Types

type ViewMode = "day" | "week" | "month" | "custom";

interface Props {
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  onOpen: (e: HillEvent) => void;
}

// ---------------------------------------------------------------------------
// Helpers

const LA = HILL_TZ;

function laDateKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LA, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function startOfWeek(d: Date): Date {
  const day = new Date(d);
  const dow = new Intl.DateTimeFormat("en-US", { timeZone: LA, weekday: "short" }).format(d);
  const offset = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(dow);
  day.setDate(day.getDate() - offset);
  return startOfDay(day);
}

function startOfDay(d: Date): Date {
  const s = new Date(d);
  s.setHours(0, 0, 0, 0);
  return s;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function startOfMonth(d: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: LA, year: "numeric", month: "2-digit", day: "2-digit" }).format(d).split("-");
  return new Date(`${parts[0]}-${parts[1]}-01`);
}

function daysInMonth(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: LA, year: "numeric", month: "2-digit", day: "2-digit" }).format(d).split("-");
  return new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
}

function fmt(d: Date, opts: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: LA, ...opts }).format(d);
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// ---------------------------------------------------------------------------
// Event block used inside day cells

function EventBlock({ event, now, onClick }: { event: HillEvent; now: Date; onClick: () => void }) {
  const style = tagStyle(event.tags);
  const live = isLive(event, now);
  const startTime = fmt(new Date(event.startsAt), { hour: "numeric", minute: "2-digit" });
  return (
    <button
      className={`cal-event-block ${live ? "live" : ""}`}
      style={{ background: style.tone }}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${event.title} · ${placeLabel(event)}`}
    >
      <span className="cal-event-emoji">{style.emoji}</span>
      <span className="cal-event-label">
        <b>{event.title}</b>
        <small>{startTime} · {placeLabel(event)}</small>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Day column (shared by Day and Week views)

function DayColumn({
  date,
  events,
  rsvps,
  profile,
  now,
  onOpen,
  isToday,
  compact,
}: {
  date: Date;
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  onOpen: (e: HillEvent) => void;
  isToday: boolean;
  compact?: boolean;
}) {
  const dayLabel = fmt(date, { weekday: "short" });
  const dayNum = fmt(date, { day: "numeric" });

  return (
    <div className={`cal-day-col ${isToday ? "today" : ""}`}>
      <div className="cal-day-header">
        <span className="cal-day-name">{dayLabel}</span>
        <span className={`cal-day-num ${isToday ? "today-pill" : ""}`}>{dayNum}</span>
      </div>
      <div className="cal-day-body">
        {events.length === 0 ? (
          <span className="cal-empty-day">{compact ? "" : "Nothing"}</span>
        ) : (
          events.map((e) =>
            compact ? (
              <EventBlock key={e.id} event={e} now={now} onClick={() => onOpen(e)} />
            ) : (
              <EventCard key={e.id} event={e} rsvps={rsvps.get(e.id) ?? []} profile={profile} now={now} onOpen={onOpen} compact />
            ),
          )
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Day view

function DayView({ anchor, myEvents, rsvps, profile, now, onOpen }: {
  anchor: Date; myEvents: HillEvent[]; rsvps: Map<string, Rsvp[]>; profile: Profile; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const key = laDateKey(anchor);
  const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);
  const isToday = key === laDateKey(now);
  return (
    <div className="cal-day-view">
      <DayColumn date={anchor} events={dayEvents} rsvps={rsvps} profile={profile} now={now} onOpen={onOpen} isToday={isToday} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week view

function WeekView({ anchor, myEvents, rsvps, profile, now, onOpen }: {
  anchor: Date; myEvents: HillEvent[]; rsvps: Map<string, Rsvp[]>; profile: Profile; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const sunday = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  const todayKey = laDateKey(now);
  return (
    <div className="cal-week-view">
      {days.map((d) => {
        const key = laDateKey(d);
        const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);
        return (
          <DayColumn key={key} date={d} events={dayEvents} rsvps={rsvps} profile={profile} now={now} onOpen={onOpen} isToday={key === todayKey} compact />
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Month view

function MonthView({ anchor, myEvents, now, onOpen }: {
  anchor: Date; myEvents: HillEvent[]; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const som = startOfMonth(anchor);
  const totalDays = daysInMonth(anchor);
  const startDow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    fmt(som, { weekday: "short" }),
  );
  const cells: (Date | null)[] = [
    ...Array(startDow).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => addDays(som, i)),
  ];
  // Pad to full weeks
  while (cells.length % 7 !== 0) cells.push(null);

  const todayKey = laDateKey(now);
  const byDay = new Map<string, HillEvent[]>();
  for (const e of myEvents) {
    const k = laDateKey(new Date(e.startsAt));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }

  return (
    <div className="cal-month-view">
      {WEEKDAYS.map((d) => (
        <div key={d} className="cal-month-weekday">{d}</div>
      ))}
      {cells.map((d, i) => {
        if (!d) return <div key={`empty-${i}`} className="cal-month-cell empty" />;
        const key = laDateKey(d);
        const cellEvents = byDay.get(key) ?? [];
        const isToday = key === todayKey;
        return (
          <div key={key} className={`cal-month-cell ${isToday ? "today" : ""}`}>
            <span className={`cal-month-day-num ${isToday ? "today-pill" : ""}`}>{fmt(d, { day: "numeric" })}</span>
            <div className="cal-month-events">
              {cellEvents.slice(0, 3).map((e) => {
                const style = tagStyle(e.tags);
                return (
                  <button
                    key={e.id}
                    className={`cal-month-pill ${isLive(e, now) ? "live" : ""}`}
                    style={{ background: style.tone }}
                    onClick={() => onOpen(e)}
                    title={e.title}
                  >
                    {style.emoji} {e.title}
                  </button>
                );
              })}
              {cellEvents.length > 3 && (
                <span className="cal-month-more">+{cellEvents.length - 3} more</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Custom range view

function CustomView({ start, end, myEvents, rsvps, profile, now, onOpen }: {
  start: Date; end: Date; myEvents: HillEvent[]; rsvps: Map<string, Rsvp[]>; profile: Profile; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const days: Date[] = [];
  let cur = startOfDay(new Date(start));
  const endDay = startOfDay(new Date(end));
  while (cur <= endDay && days.length < 60) { // cap at 60 days
    days.push(new Date(cur));
    cur = addDays(cur, 1);
  }
  const todayKey = laDateKey(now);
  return (
    <div className="cal-custom-view">
      {days.map((d) => {
        const key = laDateKey(d);
        const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);
        if (dayEvents.length === 0) return null;
        return (
          <DayColumn key={key} date={d} events={dayEvents} rsvps={rsvps} profile={profile} now={now} onOpen={onOpen} isToday={key === todayKey} />
        );
      })}
      {days.every((d) => {
        const key = laDateKey(d);
        return myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key).length === 0;
      }) && (
        <div className="cal-no-events">
          <span>🗓️</span>
          <p>No events you're attending in this range.</p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main CalendarView

export function CalendarView({ events, rsvps, profile, now, onOpen }: Props) {
  const [mode, setMode] = useState<ViewMode>("week");
  const [anchor, setAnchor] = useState<Date>(() => startOfDay(now));
  const [customStart, setCustomStart] = useState<string>(() => laDateKey(now));
  const [customEnd, setCustomEnd] = useState<string>(() => laDateKey(addDays(now, 13)));

  // Only events the user has RSVPed to
  const myEventIds = useMemo(() => {
    const ids = new Set<string>();
    rsvps.forEach((list) => {
      for (const r of list) {
        if (r.userId === profile.userId) ids.add(r.eventId);
      }
    });
    return ids;
  }, [rsvps, profile.userId]);

  const myEvents = useMemo(
    () => events.filter((e) => myEventIds.has(e.id)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [events, myEventIds],
  );

  // Nav label and step logic
  const navLabel = useMemo(() => {
    if (mode === "day") return fmt(anchor, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    if (mode === "week") {
      const sun = startOfWeek(anchor);
      const sat = addDays(sun, 6);
      const sameMo = fmt(sun, { month: "short" }) === fmt(sat, { month: "short" });
      return sameMo
        ? `${fmt(sun, { month: "long" })} ${fmt(sun, { day: "numeric" })}–${fmt(sat, { day: "numeric" })}, ${fmt(sat, { year: "numeric" })}`
        : `${fmt(sun, { month: "short", day: "numeric" })} – ${fmt(sat, { month: "short", day: "numeric", year: "numeric" })}`;
    }
    if (mode === "month") return fmt(anchor, { month: "long", year: "numeric" });
    return "Custom range";
  }, [mode, anchor]);

  function step(dir: 1 | -1) {
    if (mode === "day") setAnchor((a) => addDays(a, dir));
    else if (mode === "week") setAnchor((a) => addDays(a, dir * 7));
    else if (mode === "month") {
      setAnchor((a) => {
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: LA, year: "numeric", month: "2-digit", day: "2-digit" }).format(a).split("-");
        const y = Number(parts[0]);
        const m = Number(parts[1]) - 1 + dir;
        return new Date(y, m, 1);
      });
    }
  }

  function goToday() {
    setAnchor(startOfDay(now));
  }

  const totalMine = myEvents.length;

  return (
    <div className="cal-shell">
      <div className="cal-header">
        <div className="cal-header-top">
          <div>
            <h1 className="cal-title">Your Calendar</h1>
            <p className="cal-subtitle muted">
              {totalMine === 0
                ? "RSVP to events to see them here."
                : `${totalMine} event${totalMine === 1 ? "" : "s"} you're attending`}
            </p>
          </div>
          <div className="cal-mode-tabs">
            {(["day", "week", "month", "custom"] as ViewMode[]).map((m) => (
              <button key={m} className={`cal-mode-btn ${mode === m ? "active" : ""}`} onClick={() => setMode(m)}>
                {m.charAt(0).toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {mode !== "custom" && (
          <div className="cal-nav">
            <button className="cal-nav-btn" onClick={() => step(-1)} aria-label="Previous">‹</button>
            <span className="cal-nav-label">{navLabel}</span>
            <button className="cal-nav-btn" onClick={() => step(1)} aria-label="Next">›</button>
            <button className="cal-today-btn" onClick={goToday}>Today</button>
          </div>
        )}

        {mode === "custom" && (
          <div className="cal-custom-inputs">
            <label>
              From
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} max={customEnd} />
            </label>
            <label>
              To
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} min={customStart} />
            </label>
          </div>
        )}
      </div>

      <div className="cal-body">
        {mode === "day" && <DayView anchor={anchor} myEvents={myEvents} rsvps={rsvps} profile={profile} now={now} onOpen={onOpen} />}
        {mode === "week" && <WeekView anchor={anchor} myEvents={myEvents} rsvps={rsvps} profile={profile} now={now} onOpen={onOpen} />}
        {mode === "month" && <MonthView anchor={anchor} myEvents={myEvents} now={now} onOpen={onOpen} />}
        {mode === "custom" && (
          <CustomView
            start={customStart ? new Date(customStart + "T00:00") : now}
            end={customEnd ? new Date(customEnd + "T23:59") : addDays(now, 13)}
            myEvents={myEvents}
            rsvps={rsvps}
            profile={profile}
            now={now}
            onOpen={onOpen}
          />
        )}
      </div>
    </div>
  );
}
