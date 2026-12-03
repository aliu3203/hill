import { useMemo, useRef, useState } from "react";
import { HILL_TZ } from "../../amplify/shared/hill";
import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { isLive, placeLabel, tagStyle } from "../lib/format";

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
// Time-grid constants
// Each hour row is HOUR_PX tall. 1 minute = HOUR_PX/60 px.
// Total grid height = HOUR_PX * 24.

const HOUR_PX = 64; // px per hour row
const TOTAL_PX = HOUR_PX * 24;

// ---------------------------------------------------------------------------
// Helpers

const LA = HILL_TZ;

function laDateKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: LA, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

// Returns { hour, minute } in LA local time for a UTC ISO string.
function laHourMin(iso: string): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: LA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return { hour: h === 24 ? 0 : h, minute: m };
}

// px offset from top of the 24-hour grid for a given UTC ISO time.
function topPx(iso: string): number {
  const { hour, minute } = laHourMin(iso);
  return (hour * 60 + minute) * (HOUR_PX / 60);
}

// Duration in px given two UTC ISO strings.
function heightPx(startsAt: string, endsAt: string): number {
  const startMs = new Date(startsAt).getTime();
  const endMs = new Date(endsAt).getTime();
  const mins = Math.max(30, (endMs - startMs) / 60000); // min 30-min visual height
  return mins * (HOUR_PX / 60);
}

function startOfWeek(d: Date): Date {
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    new Intl.DateTimeFormat("en-US", { timeZone: LA, weekday: "short" }).format(d),
  );
  const r = new Date(d);
  r.setDate(r.getDate() - dow);
  r.setHours(0, 0, 0, 0);
  return r;
}

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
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
const HOURS = Array.from({ length: 24 }, (_, i) => i); // 0..23

function fmtHour(h: number): string {
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

// ---------------------------------------------------------------------------
// Now-line: red horizontal rule at the current time, only shown for today.

function NowLine({ now }: { now: Date }) {
  const { hour, minute } = laHourMin(now.toISOString());
  const top = (hour * 60 + minute) * (HOUR_PX / 60);
  return <div className="cal-now-line" style={{ top }} />;
}

// ---------------------------------------------------------------------------
// Single positioned event block inside the grid.

function GridEvent({
  event,
  now,
  onClick,
  slim, // true in week view to save horizontal space
}: {
  event: HillEvent;
  now: Date;
  onClick: () => void;
  slim?: boolean;
}) {
  const style = tagStyle(event.tags);
  const live = isLive(event, now);
  const top = topPx(event.startsAt);
  const height = heightPx(event.startsAt, event.endsAt);
  const startLabel = fmt(new Date(event.startsAt), { hour: "numeric", minute: "2-digit" });
  const endLabel = fmt(new Date(event.endsAt), { hour: "numeric", minute: "2-digit" });

  return (
    <button
      className={`cal-grid-event ${live ? "live" : ""} ${slim ? "slim" : ""}`}
      style={{ top, height, background: style.tone }}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${event.title} · ${startLabel}–${endLabel}`}
    >
      <span className="cal-grid-emoji">{style.emoji}</span>
      <span className="cal-grid-label">
        <b>{event.title}</b>
        {!slim && <small>{startLabel}–{endLabel}</small>}
        {!slim && <small>{placeLabel(event)}</small>}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// The 24-hour grid column body (shared between Day and Week).
// The outer wrapper supplies position:relative so events can be absolute.

function GridColumn({
  events,
  now,
  isToday,
  onOpen,
  slim,
}: {
  events: HillEvent[];
  now: Date;
  isToday: boolean;
  onOpen: (e: HillEvent) => void;
  slim?: boolean;
}) {
  return (
    <div className="cal-grid-col" style={{ height: TOTAL_PX }}>
      {/* Hour grid lines */}
      {HOURS.map((h) => (
        <div key={h} className="cal-grid-row" style={{ top: h * HOUR_PX, height: HOUR_PX }} />
      ))}
      {/* Current-time line */}
      {isToday && <NowLine now={now} />}
      {/* Events */}
      {events.map((e) => (
        <GridEvent key={e.id} event={e} now={now} onClick={() => onOpen(e)} slim={slim} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hour gutter — the left column showing hour labels.

function HourGutter() {
  return (
    <div className="cal-hour-gutter" style={{ height: TOTAL_PX }}>
      {HOURS.map((h) => (
        <div key={h} className="cal-hour-label" style={{ top: h * HOUR_PX }}>
          {fmtHour(h)}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Day view

function DayView({
  anchor,
  myEvents,
  now,
  onOpen,
}: {
  anchor: Date;
  myEvents: HillEvent[];
  now: Date;
  onOpen: (e: HillEvent) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const key = laDateKey(anchor);
  const isToday = key === laDateKey(now);
  const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);

  // Scroll to 7 AM on mount so the user doesn't start at midnight.
  const didScroll = useRef(false);
  if (!didScroll.current && scrollRef.current) {
    scrollRef.current.scrollTop = 7 * HOUR_PX;
    didScroll.current = true;
  }

  return (
    <div className="cal-timegrid-wrap">
      {/* Day header */}
      <div className="cal-timegrid-header">
        <div className="cal-gutter-spacer" />
        <div className={`cal-day-head-cell ${isToday ? "today" : ""}`}>
          <span className="cal-day-name">{fmt(anchor, { weekday: "short" }).toUpperCase()}</span>
          <span className={`cal-day-num ${isToday ? "today-pill" : ""}`}>{fmt(anchor, { day: "numeric" })}</span>
        </div>
      </div>
      {/* Scrollable grid */}
      <div className="cal-timegrid-scroll" ref={scrollRef}>
        <HourGutter />
        <div className="cal-timegrid-cols">
          <GridColumn events={dayEvents} now={now} isToday={isToday} onOpen={onOpen} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week view

function WeekView({
  anchor,
  myEvents,
  now,
  onOpen,
}: {
  anchor: Date;
  myEvents: HillEvent[];
  now: Date;
  onOpen: (e: HillEvent) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sunday = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
  const todayKey = laDateKey(now);

  const didScroll = useRef(false);
  if (!didScroll.current && scrollRef.current) {
    scrollRef.current.scrollTop = 7 * HOUR_PX;
    didScroll.current = true;
  }

  return (
    <div className="cal-timegrid-wrap">
      {/* Day headers */}
      <div className="cal-timegrid-header">
        <div className="cal-gutter-spacer" />
        {days.map((d) => {
          const key = laDateKey(d);
          const isToday = key === todayKey;
          return (
            <div key={key} className={`cal-day-head-cell ${isToday ? "today" : ""}`}>
              <span className="cal-day-name">{fmt(d, { weekday: "short" }).toUpperCase()}</span>
              <span className={`cal-day-num ${isToday ? "today-pill" : ""}`}>{fmt(d, { day: "numeric" })}</span>
            </div>
          );
        })}
      </div>
      {/* Scrollable grid */}
      <div className="cal-timegrid-scroll" ref={scrollRef}>
        <HourGutter />
        <div className="cal-timegrid-cols week">
          {days.map((d) => {
            const key = laDateKey(d);
            const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);
            return (
              <GridColumn key={key} events={dayEvents} now={now} isToday={key === todayKey} onOpen={onOpen} slim />
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Month view (unchanged — no time grid needed)

function MonthView({ anchor, myEvents, now, onOpen }: {
  anchor: Date; myEvents: HillEvent[]; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const som = startOfMonth(anchor);
  const totalDays = daysInMonth(anchor);
  const startDow = WEEKDAYS.indexOf(fmt(som, { weekday: "short" }));
  const cells: (Date | null)[] = [
    ...Array(startDow).fill(null),
    ...Array.from({ length: totalDays }, (_, i) => addDays(som, i)),
  ];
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
// Custom range view (day-by-day list, no time grid needed)

function CustomView({ start, end, myEvents, rsvps, profile, now, onOpen }: {
  start: Date; end: Date; myEvents: HillEvent[];
  rsvps: Map<string, Rsvp[]>; profile: Profile; now: Date; onOpen: (e: HillEvent) => void;
}) {
  const days: Date[] = [];
  let cur = startOfDay(new Date(start));
  const endDay = startOfDay(new Date(end));
  while (cur <= endDay && days.length < 60) {
    days.push(new Date(cur));
    cur = addDays(cur, 1);
  }
  const todayKey = laDateKey(now);
  const hasAny = days.some((d) => myEvents.some((e) => laDateKey(new Date(e.startsAt)) === laDateKey(d)));

  return (
    <div className="cal-custom-view">
      {!hasAny && (
        <div className="cal-no-events">
          <span>🗓️</span>
          <p>No events you're attending in this range.</p>
        </div>
      )}
      {days.map((d) => {
        const key = laDateKey(d);
        const dayEvents = myEvents.filter((e) => laDateKey(new Date(e.startsAt)) === key);
        if (dayEvents.length === 0) return null;
        const isToday = key === todayKey;
        return (
          <div key={key} className="cal-custom-day">
            <div className={`cal-custom-day-header ${isToday ? "today" : ""}`}>
              <span className="cal-day-name">{fmt(d, { weekday: "short" }).toUpperCase()}</span>
              <span className={`cal-day-num ${isToday ? "today-pill" : ""}`}>{fmt(d, { month: "short", day: "numeric" })}</span>
            </div>
            <div className="cal-custom-events">
              {dayEvents.map((e) => {
                const style = tagStyle(e.tags);
                const live = isLive(e, now);
                const startLabel = fmt(new Date(e.startsAt), { hour: "numeric", minute: "2-digit" });
                const endLabel = fmt(new Date(e.endsAt), { hour: "numeric", minute: "2-digit" });
                return (
                  <button
                    key={e.id}
                    className={`cal-custom-event-row ${live ? "live" : ""}`}
                    style={{ background: style.tone }}
                    onClick={() => onOpen(e)}
                  >
                    <span className="cal-grid-emoji">{style.emoji}</span>
                    <span className="cal-grid-label">
                      <b>{e.title}</b>
                      <small>{startLabel}–{endLabel} · {placeLabel(e)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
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
            <button className="cal-today-btn" onClick={() => setAnchor(startOfDay(now))}>Today</button>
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
        {mode === "day"   && <DayView  anchor={anchor} myEvents={myEvents} now={now} onOpen={onOpen} />}
        {mode === "week"  && <WeekView anchor={anchor} myEvents={myEvents} now={now} onOpen={onOpen} />}
        {mode === "month" && <MonthView anchor={anchor} myEvents={myEvents} now={now} onOpen={onOpen} />}
        {mode === "custom" && (
          <CustomView
            start={customStart ? new Date(customStart + "T00:00") : now}
            end={customEnd   ? new Date(customEnd   + "T23:59") : addDays(now, 13)}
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
