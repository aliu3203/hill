import { useEffect, useMemo, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import { GeolocateControl, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl, type ErrorEvent } from "maplibre-gl";
// MapLibre runs tile parsing in a web worker shipped as a separate file; have
// Vite emit it and tell MapLibre where it is, or the map fails to load.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { HILL_CENTER, PLACES, placeById } from "../../amplify/shared/hill";
import type { HillEvent, Profile, Rsvp } from "../lib/client";
import { applyFilters } from "../lib/filter";
import { isLive, tagStyle } from "../lib/format";
import { EventCard } from "./EventCard";
import type { FilterState } from "./Filters";

// Free OpenStreetMap-based tiles, no API key. The spec's Amazon Location
// Service tiles replace this on the club account (docs/decisions.md).
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

setWorkerUrl(workerUrl);

export function MapView({
  events,
  rsvps,
  profile,
  now,
  filters,
  onOpen,
}: {
  events: HillEvent[];
  rsvps: Map<string, Rsvp[]>;
  profile: Profile;
  now: Date;
  filters: FilterState;
  onOpen: (e: HillEvent) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef<Marker[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [mapError, setMapError] = useState(false);

  const shown = useMemo(() => applyFilters(events, filters, profile, now), [events, filters, profile, now]);
  const byPlace = useMemo(() => {
    const m = new Map<string, HillEvent[]>();
    for (const e of shown) m.set(e.placeId, [...(m.get(e.placeId) ?? []), e]);
    return m;
  }, [shown]);

  useEffect(() => {
    if (!container.current) return;
    const m = new MapLibreMap({
      container: container.current,
      style: STYLE_URL,
      center: [HILL_CENTER.lng, HILL_CENTER.lat],
      zoom: 16,
      minZoom: 14,
      maxBounds: [
        [-118.462, 34.066],
        [-118.44, 34.08],
      ],
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    // The browser's location centres the map on the device only; it is never sent to Hill.
    m.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), "top-right");
    m.on("error", (e: ErrorEvent) => {
      console.warn("map error", e.error);
      if (!m.isStyleLoaded()) setMapError(true);
    });
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // One pin per place with something on, showing the count. Live posts pulse.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    markers.current.forEach((mk) => mk.remove());
    markers.current = [];
    for (const [placeId, list] of byPlace) {
      const place = placeById(placeId);
      if (!place) continue;
      const el = document.createElement("button");
      el.className = `map-pin ${list.some((e) => isLive(e, now)) ? "live" : ""} ${selected === placeId ? "selected" : ""}`;
      el.setAttribute("aria-label", `${place.name}: ${list.length} ${list.length === 1 ? "post" : "posts"}`);
      el.innerHTML = `<span>${tagStyle(list[0].tags).emoji}</span>${list.length > 1 ? `<b>${list.length}</b>` : ""}`;
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setSelected(placeId);
      });
      // The teardrop's tip sits about 9px below the element box once rotated.
      markers.current.push(new Marker({ element: el, anchor: "bottom", offset: [0, 9] }).setLngLat([place.lng, place.lat]).addTo(m));
    }
  }, [byPlace, selected, now]);

  const selectedPlace = selected ? placeById(selected) : undefined;
  const selectedEvents = selected ? byPlace.get(selected) ?? [] : [];

  return (
    <div className="map-layout">
      <div className="map-wrap">
        <div ref={container} className="map" role="region" aria-label="Map of the Hill" />
        {mapError && <p className="map-fallback">The map couldn't load. The feed still has everything.</p>}
        <div className="map-legend">
          <span>
            <i className="legend-live" /> Happening now
          </span>
          <span>
            {shown.length} {shown.length === 1 ? "post" : "posts"} at {byPlace.size} {byPlace.size === 1 ? "place" : "places"}
          </span>
        </div>
      </div>
      <aside className="map-side">
        {selectedPlace ? (
          <>
            <div className="section-heading">
              <h2>{selectedPlace.name}</h2>
              <button className="link-button" onClick={() => setSelected(null)}>
                All places
              </button>
            </div>
            {selectedEvents.length ? (
              selectedEvents.map((e) => <EventCard key={e.id} event={e} rsvps={rsvps.get(e.id) ?? []} profile={profile} now={now} onOpen={onOpen} compact />)
            ) : (
              <p className="muted">Nothing here for this time filter.</p>
            )}
          </>
        ) : (
          <>
            <h2 className="side-title">Tap a pin</h2>
            <ul className="place-list">
              {PLACES.filter((p) => byPlace.has(p.id)).map((p) => (
                <li key={p.id}>
                  <button onClick={() => setSelected(p.id)}>
                    <span>{p.name}</span>
                    <b>{byPlace.get(p.id)!.length}</b>
                  </button>
                </li>
              ))}
              {byPlace.size === 0 && <li className="muted">Nothing on for this time filter yet.</li>}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}
