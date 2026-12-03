import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuthenticator } from "@aws-amplify/ui-react";
import { fetchUserAttributes } from "aws-amplify/auth";
import { client, type FlyerDraft, type HillEvent, type Profile } from "./lib/client";
import { useLiveEvents, useLiveRsvps, useNow } from "./lib/live";
import { fmtLongDay, initials } from "./lib/format";
import { Onboarding } from "./components/Onboarding";
import { Feed } from "./components/Feed";
import { AskHill } from "./components/AskHill";
import { Me } from "./components/Me";
import { Moderate } from "./components/Moderate";
import { useIsModerator } from "./lib/moderator";
import { EventDetail } from "./components/EventDetail";
import { PostForm } from "./components/PostForm";
import { ScanFlyer } from "./components/ScanFlyer";
import { ToastProvider } from "./components/Toast";
import { Filters, type FilterState } from "./components/Filters";
import { CalendarView } from "./components/CalendarView";

// MapLibre is large, so the map loads only when the Map tab is opened.
const MapView = lazy(() => import("./components/MapView").then((m) => ({ default: m.MapView })));

// Catches render errors inside a tab so one broken component can't blank the
// whole shell. Shows the actual error message to make debugging easier.
class TabErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null };
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="empty">
          <span className="empty-emoji">⚠️</span>
          <h3>Something went wrong</h3>
          <p className="banner error" style={{ marginTop: 8 }}>{this.state.error}</p>
          <button className="primary-button inline" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function TabPane({ children }: { children: ReactNode }) {
  return (
    <TabErrorBoundary>
      <Suspense fallback={<div className="empty">Loading…</div>}>
        {children}
      </Suspense>
    </TabErrorBoundary>
  );
}

type Tab = "feed" | "map" | "ask" | "cal" | "me" | "mod";

export interface PostDraft {
  kind: "EVENT" | "HANGOUT";
  flyer?: FlyerDraft & { s3Key: string };
}

export function App() {
  const { user, signOut } = useAuthenticator((ctx) => [ctx.user]);
  const userId = user.userId;
  // undefined = loading; null = confirmed no profile yet (show onboarding).
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    // Retry a couple of times: right after sign-in, or on a flaky phone
    // connection, the first call can fail. A failed load must never be read
    // as "no profile", or a returning user would be sent to onboarding.
    (async () => {
      let lastError = "Unknown error";
      for (let i = 0; i < 3 && !cancelled; i++) {
        if (i > 0) await new Promise((r) => setTimeout(r, 800 * i));
        try {
          const { data, errors } = await client.models.UserProfile.get({ userId });
          if (!errors?.length) {
            if (!cancelled) setProfile(data ?? null);
            return;
          }
          lastError = errors.map((e) => e.message).join("; ");
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
      if (!cancelled) setLoadError(lastError);
    })();
    fetchUserAttributes()
      .then((attrs) => !cancelled && setEmail(attrs.email ?? ""))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, attempt]);

  if (loadError && profile === undefined) {
    return (
      <div className="onboarding">
        <div className="onboarding-card">
          <div className="brand big">
            Hill<span className="brand-dot">.</span>
          </div>
          <h1>Couldn't connect.</h1>
          <p className="muted">Check your connection and try again.</p>
          <p className="banner error">{loadError}</p>
          <div className="row-actions">
            <button className="primary-button inline" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </button>
            <button className="link-button" onClick={signOut}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }
  if (profile === undefined) return <div className="splash">Hill.</div>;

  return (
    <ToastProvider>
      {profile ? (
        <Shell profile={profile} email={email} onProfile={setProfile} signOut={signOut} />
      ) : (
        <Onboarding userId={userId} email={email} onDone={setProfile} signOut={signOut} />
      )}
    </ToastProvider>
  );
}

function Shell({
  profile,
  email,
  onProfile,
  signOut,
}: {
  profile: Profile;
  email: string;
  onProfile: (p: Profile) => void;
  signOut: () => void;
}) {
  const [tab, setTabState] = useState<Tab>(() => {
    const t = new URLSearchParams(location.search).get("tab");
    return t === "map" || t === "ask" || t === "me" || t === "mod" || t === "cal" ? t : "feed";
  });
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    const url = new URL(location.href);
    if (t === "feed") url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    history.replaceState(null, "", url);
  }, []);
  const [filters, setFilters] = useState<FilterState>({ time: "week", interest: null });
  const [openEventId, setOpenEventId] = useState<string | null>(() => new URLSearchParams(location.search).get("event"));
  const [post, setPost] = useState<PostDraft | null>(null);
  const [scanning, setScanning] = useState(false);
  const { events, ready, error } = useLiveEvents();
  const { byEvent } = useLiveRsvps();
  const now = useNow();
  const isModerator = useIsModerator();

  const openEvent = useMemo(() => events.find((e) => e.id === openEventId) ?? null, [events, openEventId]);

  const showEvent = useCallback((id: string | null) => {
    setOpenEventId(id);
    const url = new URL(location.href);
    if (id) url.searchParams.set("event", id);
    else url.searchParams.delete("event");
    history.replaceState(null, "", url);
  }, []);

  const common = { events, rsvps: byEvent, profile, now, onOpen: (e: HillEvent) => showEvent(e.id) };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setTab("feed")} aria-label="Hill home">
          Hill<span className="brand-dot">.</span>
        </button>
        <nav className="tabs" aria-label="Sections">
          <TabButton tab="feed" current={tab} onSelect={setTab} icon="⌾" label="Feed" />
          <TabButton tab="map" current={tab} onSelect={setTab} icon="⌖" label="Map" />
          <TabButton tab="ask" current={tab} onSelect={setTab} icon="✦" label="Ask Hill" />
          <TabButton tab="cal" current={tab} onSelect={setTab} icon="📅" label="Calendar" />
          {isModerator && <TabButton tab="mod" current={tab} onSelect={setTab} icon="⚑" label="Moderate" />}
          <TabButton tab="me" current={tab} onSelect={setTab} icon={initials(profile.displayName)} label="Me" avatar />
        </nav>
        <div className="top-actions">
          <button className="scan-chip" onClick={() => setScanning(true)}>
            <span>✦</span> Snap a flyer
          </button>
          <button className="create-button" onClick={() => setPost({ kind: "EVENT" })}>
            <span>＋</span> Post
          </button>
        </div>
      </header>

      <main className="main-content">
        {tab === "feed" && (
          <TabPane>
            <section className="hero">
              <div>
                <p className="eyebrow">{fmtLongDay(now).toUpperCase()}</p>
                <h1>Hey {profile.displayName.split(" ")[0]}, what's the move?</h1>
                <p>Everything happening around the Hill, right now.</p>
              </div>
            </section>
            <Filters value={filters} onChange={setFilters} />
            {error && <p className="banner error">{error}</p>}
            <Feed {...common} filters={filters} ready={ready} onPost={() => setPost({ kind: "HANGOUT" })} />
          </TabPane>
        )}
        {tab === "map" && (
          <TabPane>
            <Filters value={filters} onChange={setFilters} />
            <MapView {...common} filters={filters} />
          </TabPane>
        )}
        {tab === "ask" && <TabPane><AskHill {...common} /></TabPane>}
        {tab === "cal" && <TabPane><CalendarView events={events} rsvps={byEvent} profile={profile} now={now} onOpen={(e) => showEvent(e.id)} /></TabPane>}
        {tab === "me" && <TabPane><Me {...common} email={email} onProfile={onProfile} signOut={signOut} /></TabPane>}
        {tab === "mod" && isModerator && <TabPane><Moderate now={now} /></TabPane>}
      </main>

      <button className="fab" onClick={() => setPost({ kind: "HANGOUT" })} aria-label="Post a hangout">
        ＋
      </button>

      {openEvent && (
        <EventDetail event={openEvent} rsvps={byEvent.get(openEvent.id) ?? []} profile={profile} now={now} onClose={() => showEvent(null)} />
      )}
      {post && <PostForm draft={post} profile={profile} onClose={() => setPost(null)} onPosted={(id) => { setPost(null); showEvent(id); }} />}
      {scanning && (
        <ScanFlyer
          events={events}
          onClose={() => setScanning(false)}
          onDraft={(flyer) => {
            setScanning(false);
            setPost({ kind: "EVENT", flyer });
          }}
          onManual={() => {
            setScanning(false);
            setPost({ kind: "EVENT" });
          }}
          onOpenExisting={(id) => {
            setScanning(false);
            showEvent(id);
          }}
        />
      )}
    </div>
  );
}

function TabButton(props: { tab: Tab; current: Tab; onSelect: (t: Tab) => void; icon: string; label: string; avatar?: boolean }) {
  const active = props.tab === props.current;
  return (
    <button className={`tab ${active ? "active" : ""}`} aria-current={active ? "page" : undefined} onClick={() => props.onSelect(props.tab)}>
      <span className={props.avatar ? "tab-avatar" : "tab-icon"}>{props.icon}</span>
      <b>{props.label}</b>
    </button>
  );
}
