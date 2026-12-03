import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLACES,
  buildIcs,
  dedupeKey,
  expiresAtFor,
  laLocalToUtcIso,
  utcToLaLocal,
  zoneOffsetMinutes,
} from "../amplify/shared/hill";

test("LA offset is -8h in winter and -7h in summer", () => {
  assert.equal(zoneOffsetMinutes(new Date("2026-12-04T12:00:00Z")), -480);
  assert.equal(zoneOffsetMinutes(new Date("2026-07-04T12:00:00Z")), -420);
});

test("LA wall-clock time converts to UTC", () => {
  assert.equal(laLocalToUtcIso("2026-12-04T20:00"), "2026-12-05T04:00:00.000Z");
  assert.equal(laLocalToUtcIso("2026-07-04T20:00"), "2026-07-05T03:00:00.000Z");
});

test("conversion is correct on both sides of daylight-saving changes", () => {
  // Clocks went forward at 2am on 2026-03-08 and back at 2am on 2026-11-01.
  assert.equal(laLocalToUtcIso("2026-03-08T01:30"), "2026-03-08T09:30:00.000Z");
  assert.equal(laLocalToUtcIso("2026-03-08T03:30"), "2026-03-08T10:30:00.000Z");
  assert.equal(laLocalToUtcIso("2026-11-01T03:00"), "2026-11-01T11:00:00.000Z");
});

test("UTC round-trips to the datetime-local format", () => {
  assert.equal(utcToLaLocal("2026-12-05T04:00:00.000Z"), "2026-12-04T20:00");
  assert.equal(utcToLaLocal(laLocalToUtcIso("2026-05-01T09:15")), "2026-05-01T09:15");
});

test("rejects malformed local times", () => {
  assert.throws(() => laLocalToUtcIso("tomorrow at 8"));
});

test("dedupe key ignores case, punctuation and minutes", () => {
  const a = dedupeKey("Hill Game Night!", "covel-commons", "2026-12-05T04:00:00.000Z");
  const b = dedupeKey("  hill game   night ", "covel-commons", "2026-12-05T04:30:00.000Z");
  const c = dedupeKey("Hill Game Night", "rieber-hall", "2026-12-05T04:00:00.000Z");
  assert.equal(a, b);
  assert.notEqual(a, c);
});

test("hangouts expire after a day, events after thirty", () => {
  const end = "2026-12-05T06:00:00.000Z";
  const endSec = Date.parse(end) / 1000;
  assert.equal(expiresAtFor("HANGOUT", end) - endSec, 24 * 3600);
  assert.equal(expiresAtFor("EVENT", end) - endSec, 30 * 24 * 3600);
});

test("places have unique IDs and sit on the Hill", () => {
  assert.equal(new Set(PLACES.map((p) => p.id)).size, PLACES.length);
  for (const p of PLACES) {
    assert.ok(p.lat > 34.068 && p.lat < 34.077, `${p.id} latitude`);
    assert.ok(p.lng > -118.456 && p.lng < -118.446, `${p.id} longitude`);
  }
});

test(".ics has a stable UID, place, 30-minute alarm and escaped text", () => {
  const ics = buildIcs(
    {
      id: "evt-123",
      title: "Boba, games; and more",
      description: "Line one\nLine two",
      startsAt: "2026-12-05T04:00:00.000Z",
      endsAt: "2026-12-05T06:00:00.000Z",
      placeId: "rieber-hall",
      placeDetail: "3rd floor lounge",
    },
    "https://hill.example.com/",
    new Date("2026-12-03T12:00:00Z"),
  );
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /\r\nUID:evt-123@hill\r\n/);
  assert.match(ics, /\r\nDTSTART:20261205T040000Z\r\n/);
  assert.match(ics, /\r\nSUMMARY:Boba\\, games\\; and more\r\n/);
  assert.match(ics, /\r\nLOCATION:Rieber Hall\\, 3rd floor lounge\r\n/);
  assert.match(ics, /\r\nTRIGGER:-PT30M\r\n/);
  assert.match(ics, /\r\nGEO:34\.\d+;-118\.\d+\r\n/);
  assert.ok(ics.split("\r\n").every((line) => line.length <= 75), "lines are folded");
});

test("daily limits reset at midnight Los Angeles time, not UTC", async () => {
  const { laDateKey } = await import("../amplify/shared/hill");
  // 11:59 PM and 12:01 AM in LA (winter, UTC-8).
  assert.equal(laDateKey(new Date("2026-12-05T07:59:00Z")), "2026-12-04");
  assert.equal(laDateKey(new Date("2026-12-05T08:01:00Z")), "2026-12-05");
  // 5 PM in LA is already the next day in UTC; the key must stay on the LA date.
  assert.equal(laDateKey(new Date("2026-12-05T01:00:00Z")), "2026-12-04");
});
