import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  Home,
  Library,
  ListMusic,
  Pause,
  Play,
  Plus,
  Radio,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  User,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";

interface TrackItem {
  title: string;
  artist: string;
  duration: number;
  thumbnail: string;
  webpage_url: string;
}

interface FilterItem {
  key: string;
  label: string;
  emoji: string;
  description: string;
}

interface LibraryItem {
  slug: string;
  name: string;
  category: string;
  default_filter?: string;
  tracks: { title: string; search?: string }[];
}

interface MusicState {
  guildId: string | null;
  guildName: string;
  vcConnected: boolean;
  vcName: string | null;
  playing: boolean;
  paused: boolean;
  loop: boolean;
  autoplay: boolean;
  volume: number;
  filter: string;
  current: TrackItem | null;
  likes: number;
  stars: number;
  saves: number;
  queue: TrackItem[];
  libraries: LibraryItem[];
  filters: FilterItem[];
}

const DEFAULT_FILTERS: FilterItem[] = [
  { key: "reset", label: "Reset", emoji: "♻️", description: "Remove every active filter" },
  { key: "bassboost", label: "Bass Boost", emoji: "🔊", description: "Punchy, fuller low end" },
  { key: "superbass", label: "Super Bass", emoji: "💥", description: "Heavy sub-bass — turn volume down first" },
  { key: "nightcore", label: "Nightcore", emoji: "⚡", description: "Faster and higher pitched" },
  { key: "vaporwave", label: "Vaporwave", emoji: "🌴", description: "Slower and lower pitched" },
  { key: "slowed", label: "Slowed", emoji: "🌙", description: "Slowed down with a warm sound" },
  { key: "lofi", label: "Lo-Fi", emoji: "📻", description: "Muffled, cozy, study-beats feel" },
  { key: "8d", label: "8D Audio", emoji: "🎧", description: "Sound rotates around your head" },
  { key: "trebleboost", label: "Treble Boost", emoji: "✨", description: "Brighter, crisper highs" },
  { key: "soft", label: "Soft", emoji: "🍃", description: "Gentler, less harsh highs" },
  { key: "pop", label: "Pop", emoji: "🎶", description: "Vocal-forward, tuned for pop" },
  { key: "karaoke", label: "Karaoke", emoji: "🎤", description: "Cuts vocals so you can sing along" },
  { key: "tremolo", label: "Tremolo", emoji: "〰️", description: "Pulsing volume wobble" },
  { key: "vibrato", label: "Vibrato", emoji: "🎻", description: "Pitch wobble, like a shaky violin" },
];

const DEMO_TRACKS: TrackItem[] = [
  {
    title: "8 Parche",
    artist: "Baani Sandhu",
    duration: 210,
    thumbnail: "https://i.ytimg.com/vi/7sK2s5v3u_Q/hqdefault.jpg",
    webpage_url: "https://www.youtube.com/watch?v=7sK2s5v3u_Q",
  },
  {
    title: "Never Gonna Give You Up",
    artist: "Rick Astley",
    duration: 213,
    thumbnail: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
    webpage_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  },
  {
    title: "Brown Munde",
    artist: "AP Dhillon",
    duration: 254,
    thumbnail: "https://i.ytimg.com/vi/VNs_cCtdbPc/hqdefault.jpg",
    webpage_url: "https://www.youtube.com/watch?v=VNs_cCtdbPc",
  },
  {
    title: "Kesariya",
    artist: "Arijit Singh",
    duration: 268,
    thumbnail: "https://i.ytimg.com/vi/BddP6PYo2gs/hqdefault.jpg",
    webpage_url: "https://www.youtube.com/watch?v=BddP6PYo2gs",
  },
  {
    title: "Blinding Lights",
    artist: "The Weeknd",
    duration: 200,
    thumbnail: "https://i.ytimg.com/vi/4NRXx6U8ABQ/hqdefault.jpg",
    webpage_url: "https://www.youtube.com/watch?v=4NRXx6U8ABQ",
  },
];

const DEFAULT_LIBRARIES: LibraryItem[] = [
  { slug: "punjabi-hits", name: "Punjabi & Desi Bangers", category: "Party / Bass", default_filter: "bassboost", tracks: [{ title: "8 Parche - Baani Sandhu" }, { title: "Brown Munde - AP Dhillon" }] },
  { slug: "bollywood-chill", name: "Bollywood Chill", category: "Slowed / Soft", default_filter: "slowed", tracks: [{ title: "Kesariya - Arijit Singh" }, { title: "Apna Bana Le - Arijit Singh" }] },
  { slug: "lofi-study", name: "Lo-Fi Study Beats", category: "Lo-Fi", default_filter: "lofi", tracks: [{ title: "Snowfall - Oneheart" }, { title: "Midnight Tokyo Lofi" }] },
  { slug: "global-pop", name: "Global Pop & Classics", category: "Pop", default_filter: "pop", tracks: [{ title: "Blinding Lights - The Weeknd" }, { title: "Never Gonna Give You Up" }] },
  { slug: "8d-spatial", name: "8D Spatial & Sub-Bass", category: "8D Audio", default_filter: "8d", tracks: [{ title: "After Dark - Mr. Kitty" }, { title: "Sweater Weather" }] },
];

function fmtTime(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export function MidnightPlayer() {
  const [botApiUrl] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem("anushka_bot_api") || "http://localhost:10000";
    }
    return "http://localhost:10000";
  });

  const [liveConnected, setLiveConnected] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<"home" | "search" | "library" | "liked" | "starred" | "playlists">("home");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [volOpen, setVolOpen] = useState(true);
  const [progress, setProgress] = useState(42);
  const [likedSet, setLikedSet] = useState<Record<string, boolean>>({});
  const [starredSet, setStarredSet] = useState<Record<string, boolean>>({});
  const [savedTracks, setSavedTracks] = useState<TrackItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const [state, setState] = useState<MusicState>({
    guildId: null,
    guildName: "Engineers Gobhi",
    vcConnected: false,
    vcName: "Lounge",
    playing: true,
    paused: false,
    loop: false,
    autoplay: true,
    volume: 80,
    filter: "reset",
    current: DEMO_TRACKS[0],
    likes: 12,
    stars: 8,
    saves: 5,
    queue: DEMO_TRACKS.slice(1),
    libraries: DEFAULT_LIBRARIES,
    filters: DEFAULT_FILTERS,
  });

  const sliderRef = useRef<HTMLDivElement | null>(null);
  const draggingVol = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

  const syncFromBot = useCallback(async () => {
    try {
      const res = await fetch(`${botApiUrl}/api/music/state`, { signal: AbortSignal.timeout(1500) });
      if (!res.ok) throw new Error("offline");
      const data = await res.json();
      setLiveConnected(true);
      setState((prev) => ({
        ...prev,
        ...data,
        playing: data.vcConnected ? data.playing : prev.playing,
        paused: data.vcConnected ? data.paused : prev.paused,
        likes: data.current ? data.likes : prev.likes,
        stars: data.current ? data.stars : prev.stars,
        saves: data.current ? data.saves : prev.saves,
        current: data.current || prev.current,
        libraries: data.libraries?.length ? data.libraries : prev.libraries,
        filters: data.filters?.length ? data.filters : prev.filters,
      }));
    } catch {
      setLiveConnected(false);
    }
  }, [botApiUrl]);

  useEffect(() => {
    syncFromBot();
    const id = setInterval(syncFromBot, 2500);
    return () => clearInterval(id);
  }, [syncFromBot]);

  useEffect(() => {
    if (!state.playing || state.paused) return;
    const t = setInterval(() => {
      setProgress((p) => (p >= 100 ? 0 : p + 0.5));
    }, 1000);
    return () => clearInterval(t);
  }, [state.playing, state.paused]);

  const sendAction = useCallback(
    async (action: string, extra: Record<string, unknown> = {}) => {
      // Optimistic real-time UI update (zero delay)
      setState((prev) => {
        const next = { ...prev };
        if (action === "toggle_pause") next.paused = !prev.paused;
        else if (action === "loop") next.loop = !prev.loop;
        else if (action === "autoplay") next.autoplay = !prev.autoplay;
        else if (action === "volume") next.volume = Number(extra.value ?? prev.volume);
        else if (action === "filter") next.filter = String(extra.value ?? "reset");
        else if (action === "stop") {
          next.playing = false;
          next.paused = false;
        } else if (action === "skip") {
          const idx = DEMO_TRACKS.findIndex((t) => t.title === prev.current?.title);
          const nextTrack = prev.queue[0] || DEMO_TRACKS[(idx + 1) % DEMO_TRACKS.length];
          next.current = nextTrack;
          next.queue = prev.queue.length > 1 ? prev.queue.slice(1) : DEMO_TRACKS.filter((t) => t.title !== nextTrack.title);
          next.paused = false;
          next.playing = true;
        } else if (action === "prev") {
          const idx = DEMO_TRACKS.findIndex((t) => t.title === prev.current?.title);
          const prevTrack = DEMO_TRACKS[(idx - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length];
          next.current = prevTrack;
          next.paused = false;
          next.playing = true;
        }
        return next;
      });

      if (action === "like" && state.current) {
        const k = state.current.title;
        const was = !!likedSet[k];
        setLikedSet((m) => ({ ...m, [k]: !was }));
        setState((p) => ({ ...p, likes: Math.max(0, p.likes + (was ? -1 : 1)) }));
        showToast(was ? "Removed from Liked Songs" : "Added to Liked Songs ❤️");
      } else if (action === "star" && state.current) {
        const k = state.current.title;
        const was = !!starredSet[k];
        setStarredSet((m) => ({ ...m, [k]: !was }));
        setState((p) => ({ ...p, stars: Math.max(0, p.stars + (was ? -1 : 1)) }));
        showToast(was ? "Removed Star" : "Starred track ⭐");
      } else if (action === "save" && state.current) {
        setSavedTracks((list) =>
          list.some((t) => t.title === state.current!.title) ? list : [state.current!, ...list]
        );
        setState((p) => ({ ...p, saves: p.saves + 1 }));
        showToast(`Saved "${state.current.title}" to your playlist 🔖`);
      } else if (action === "filter") {
        const f = state.filters.find((x) => x.key === extra.value);
        showToast(`Filter: ${f?.emoji || "🎛️"} ${f?.label || extra.value}`);
      }

      if (liveConnected) {
        try {
          const res = await fetch(`${botApiUrl}/api/music/action`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ guildId: state.guildId, action, ...extra }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.state) {
              const s = data.state;
              setState((prev) => ({
                ...prev,
                ...s,
                playing: s.vcConnected ? s.playing : prev.playing,
                paused: s.vcConnected ? s.paused : prev.paused,
                likes: s.current ? s.likes : prev.likes,
                stars: s.current ? s.stars : prev.stars,
                saves: s.current ? s.saves : prev.saves,
                current: s.current || prev.current,
              }));
            }
          }
        } catch {
          // ignore network hiccup; optimistic UI remains active
        }
      }
    },
    [botApiUrl, likedSet, liveConnected, showToast, starredSet, state.current, state.filters, state.guildId]
  );

  const playTrackNow = useCallback(
    (track: TrackItem) => {
      setState((prev) => ({
        ...prev,
        current: track,
        playing: true,
        paused: false,
      }));
      setProgress(0);
      showToast(`Playing "${track.title}"`);
      sendAction("play_query", { query: `${track.title} ${track.artist}` });
    },
    [sendAction, showToast]
  );

  // Drag-and-drop vertical volume slider (drag UP = 100%, drag DOWN = 0%)
  const updateVolumeFromPointer = useCallback(
    (clientY: number, commit: boolean) => {
      if (!sliderRef.current) return;
      const rect = sliderRef.current.getBoundingClientRect();
      const ratio = 1 - Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      const pct = Math.round(ratio * 100);
      setState((p) => ({ ...p, volume: pct }));
      if (commit) sendAction("volume", { value: pct });
    },
    [sendAction]
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingVol.current) updateVolumeFromPointer(e.clientY, false);
    };
    const onUp = (e: PointerEvent) => {
      if (draggingVol.current) {
        draggingVol.current = false;
        updateVolumeFromPointer(e.clientY, true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [updateVolumeFromPointer]);

  const cur = state.current || DEMO_TRACKS[0];
  const activeFilterObj = state.filters.find((f) => f.key === state.filter) || state.filters[0];
  const isLiked = !!likedSet[cur.title];
  const isStarred = !!starredSet[cur.title];
  const elapsedSec = Math.round(((cur.duration || 210) * progress) / 100);

  return (
    <div className="w-full max-w-[1280px] mx-auto aspect-video rounded-3xl overflow-hidden border border-[#2a231e] bg-[#0B0A09] text-[#F5EFEA] shadow-[0_30px_90px_rgba(0,0,0,0.85)] flex flex-col select-none relative">
      {toast && (
        <div className="absolute top-4 right-5 z-50 px-3.5 py-1.5 rounded-full bg-[#E8C4A8] text-[#14100E] text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* Main Workspace (Sidebar + Content) */}
      <div className="flex flex-1 min-h-0">
        {/* Left Navigation Sidebar */}
        <aside className="w-52 shrink-0 bg-[#0E0C0B] border-r border-white/[0.06] p-4 flex flex-col justify-between">
          <div className="space-y-5">
            <div className="flex items-center gap-2 px-2">
              <Sparkles className="w-4 h-4 text-[#E8C4A8]" />
              <span className="tracking-[0.22em] text-xs font-semibold text-[#F5EFEA]">AnushkaBot4</span>
            </div>

            <nav className="space-y-1 text-xs">
              {[
                { id: "home", label: "Home", icon: Home },
                { id: "search", label: "Search", icon: Search },
                { id: "library", label: "Your Library", icon: Library },
                { id: "liked", label: "Liked Songs", icon: Heart },
                { id: "starred", label: "Starred", icon: Star },
                { id: "playlists", label: "Saved Playlists", icon: ListMusic },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSidebarTab(id as typeof sidebarTab)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl transition cursor-pointer ${
                    sidebarTab === id
                      ? "bg-gradient-to-r from-[#2A1F19] to-transparent text-[#F5EFEA] font-medium"
                      : "text-[#9A9088] hover:text-[#F5EFEA] hover:bg-white/[0.04]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>

            <div>
              <div className="flex items-center justify-between px-2 mb-2 text-[10px] tracking-[0.18em] text-[#78706A] uppercase">
                <span>Your Playlists</span>
                <button
                  type="button"
                  onClick={() => sendAction("save")}
                  title="Save current track"
                  className="hover:text-[#E8C4A8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1.5">
                {state.libraries.slice(0, 4).map((lib, idx) => (
                  <button
                    key={lib.slug}
                    type="button"
                    onClick={() => {
                      const t = DEMO_TRACKS[idx % DEMO_TRACKS.length];
                      playTrackNow({ ...t, title: lib.tracks[0]?.title || t.title });
                      if (lib.default_filter) sendAction("filter", { value: lib.default_filter });
                    }}
                    className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] text-left cursor-pointer"
                  >
                    <img
                      src={DEMO_TRACKS[idx % DEMO_TRACKS.length].thumbnail}
                      alt={lib.name}
                      className="w-7 h-7 rounded-md object-cover shrink-0"
                    />
                    <span className="text-[11px] text-[#B8AFA8] truncate">{lib.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bot Connection Pill */}
          <div className="px-2 pt-2 border-t border-white/[0.06] flex items-center gap-2 text-[11px] text-[#9A9088]">
            <span className={`w-2 h-2 rounded-full ${liveConnected ? "bg-emerald-400" : "bg-[#E8C4A8]"}`} />
            <span className="truncate">{liveConnected ? `Live: ${state.guildName}` : "Interactive Studio"}</span>
          </div>
        </aside>

        {/* Center Main Canvas */}
        <main className="flex-1 min-w-0 flex flex-col p-5 overflow-y-auto bg-[radial-gradient(circle_at_75%_15%,rgba(120,65,45,0.20),transparent_55%)]">
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sendAction("prev")}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => sendAction("skip")}
                className="w-7 h-7 rounded-full bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!searchQuery.trim()) return;
                playTrackNow({
                  title: searchQuery.trim(),
                  artist: "Live Search",
                  duration: 210,
                  thumbnail: DEMO_TRACKS[0].thumbnail,
                  webpage_url: searchQuery.trim(),
                });
                setSearchQuery("");
              }}
              className="flex-1 max-w-md relative"
            >
              <Search className="w-3.5 h-3.5 text-[#8D837B] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs, artists, playlists..."
                className="w-full bg-white/[0.05] border border-white/[0.08] rounded-full pl-9 pr-4 py-1.5 text-xs text-[#F5EFEA] placeholder:text-[#7C736C] focus:outline-none focus:border-[#E8C4A8]/50"
              />
            </form>

            <div className="flex items-center gap-2 relative">
              <button
                type="button"
                onClick={() => setFilterOpen((o) => !o)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#E8C4A8]" />
                <span>{activeFilterObj?.emoji} {activeFilterObj?.label}</span>
              </button>
              <button
                type="button"
                onClick={() => showToast(liveConnected ? "Synced with Discord VC" : "Local Interactive Mode")}
                className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
              </button>

              {filterOpen && (
                <div className="absolute right-0 top-10 z-50 w-64 max-h-72 overflow-y-auto rounded-2xl bg-[#161311] border border-white/10 p-1.5 shadow-2xl">
                  {state.filters.map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        sendAction("filter", { value: f.key });
                        setFilterOpen(false);
                      }}
                      className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs cursor-pointer ${
                        state.filter === f.key ? "bg-[#E8C4A8]/15 text-[#E8C4A8]" : "hover:bg-white/[0.05] text-[#EDE6E0]"
                      }`}
                    >
                      <span className="text-sm">{f.emoji}</span>
                      <div className="min-w-0">
                        <div className="font-medium">{f.label}</div>
                        <div className="text-[10px] text-[#8D837B] truncate">{f.description}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Hero NOW PLAYING */}
          <div className="flex items-center justify-between gap-6 mb-5">
            <div className="flex items-center gap-5 min-w-0">
              <img
                src={cur.thumbnail || DEMO_TRACKS[0].thumbnail}
                alt={cur.title}
                className="w-36 h-36 rounded-2xl object-cover shadow-2xl border border-white/10 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-[10px] tracking-[0.22em] text-[#C8B29F] uppercase mb-1">
                  Now Playing {state.vcName ? `· ${state.vcName}` : ""}
                </div>
                <h2 className="text-3xl font-serif tracking-tight text-[#FBF7F4] truncate">{cur.title}</h2>
                <p className="text-base italic text-[#D5C3B3] mb-2 truncate">{cur.artist}</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => sendAction("toggle_pause")}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#E8C4A8] hover:bg-[#f0d2ba] text-[#14100E] text-xs font-semibold cursor-pointer"
                  >
                    {state.paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
                    <span>{state.paused ? "Play" : "Pause"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction("like")}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs cursor-pointer ${
                      isLiked ? "bg-rose-500/20 border-rose-400/50 text-rose-300" : "bg-white/[0.05] border-white/10 text-[#D8CFC8]"
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-current" : ""}`} />
                    <span>{state.likes}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction("star")}
                    className={`flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs cursor-pointer ${
                      isStarred ? "bg-amber-400/20 border-amber-300/50 text-amber-200" : "bg-white/[0.05] border-white/10 text-[#D8CFC8]"
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${isStarred ? "fill-current" : ""}`} />
                    <span>{state.stars}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sendAction("save")}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-[#D8CFC8] cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save ({state.saves})</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Vinyl + Live Equalizer */}
            <div className="hidden md:flex flex-col items-end justify-center shrink-0 pr-2">
              <Disc3
                className={`w-24 h-24 text-[#3a312b] ${!state.paused && state.playing ? "animate-spin" : ""}`}
                style={{ animationDuration: "6s" }}
              />
              <div className="flex items-end gap-1 h-7 mt-2">
                {[35, 70, 48, 92, 60, 82, 42, 74, 55, 88, 45, 65].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 rounded-full bg-[#E8C4A8]/70 transition-all duration-300"
                    style={{ height: state.paused ? "20%" : `${h}%` }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Made for you (Curated Libraries) */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-medium text-[#EFE7E0]">
                {sidebarTab === "playlists" ? "Saved Playlist" : "Made for you"}
              </h3>
              <button
                type="button"
                onClick={() => setSidebarTab("library")}
                className="text-[11px] text-[#9A9088] hover:text-[#E8C4A8] cursor-pointer"
              >
                See all
              </button>
            </div>
            <div className="grid grid-cols-5 gap-3">
              {state.libraries.slice(0, 5).map((lib, idx) => (
                <div
                  key={lib.slug}
                  onClick={() => {
                    const t = DEMO_TRACKS[idx % DEMO_TRACKS.length];
                    playTrackNow({ ...t, title: lib.tracks[0]?.title || t.title });
                    if (lib.default_filter) sendAction("filter", { value: lib.default_filter });
                  }}
                  className="group relative h-20 rounded-xl overflow-hidden border border-white/[0.07] cursor-pointer"
                >
                  <img
                    src={DEMO_TRACKS[idx % DEMO_TRACKS.length].thumbnail}
                    alt={lib.name}
                    className="w-full h-full object-cover opacity-55 group-hover:scale-105 transition"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent p-2.5 flex items-end justify-between">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white truncate">{lib.name}</div>
                      <div className="text-[9px] text-[#C8BEB6] truncate">{lib.category}</div>
                    </div>
                    <span className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center shrink-0">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom Split: Recently Played + Popular / Queue */}
          <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
            <div className="col-span-7">
              <h3 className="text-sm font-medium text-[#EFE7E0] mb-2">Recently played</h3>
              <div className="grid grid-cols-5 gap-2.5">
                {DEMO_TRACKS.map((t) => (
                  <button
                    key={t.title}
                    type="button"
                    onClick={() => playTrackNow(t)}
                    className="text-left group cursor-pointer"
                  >
                    <img
                      src={t.thumbnail}
                      alt={t.title}
                      className="w-full aspect-square rounded-xl object-cover mb-1.5 border border-white/[0.06] group-hover:border-[#E8C4A8]/60 transition"
                    />
                    <div className="text-[11px] font-medium text-[#EFE7E0] truncate">{t.title}</div>
                    <div className="text-[10px] text-[#8D837B] truncate">{t.artist}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-5">
              <h3 className="text-sm font-medium text-[#EFE7E0] mb-2">
                {sidebarTab === "playlists" && savedTracks.length > 0 ? "Your Saved Songs" : "Up Next / Queue"}
              </h3>
              <div className="space-y-1.5">
                {(sidebarTab === "playlists" && savedTracks.length > 0 ? savedTracks : state.queue.length ? state.queue : DEMO_TRACKS)
                  .slice(0, 4)
                  .map((t, i) => (
                    <div
                      key={`${t.title}-${i}`}
                      onClick={() => playTrackNow(t)}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl hover:bg-white/[0.05] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-[11px] text-[#7C736C] w-4">0{i + 1}</span>
                        <img src={t.thumbnail || DEMO_TRACKS[0].thumbnail} alt={t.title} className="w-8 h-8 rounded-lg object-cover shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#F5EFEA] truncate">{t.title}</div>
                          <div className="text-[10px] text-[#8D837B] truncate">{t.artist || "Queued"}</div>
                        </div>
                      </div>
                      <span className="text-[11px] text-[#8D837B] shrink-0">{fmtTime(t.duration)}</span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Bottom Transport & Vertical Drag Volume Bar */}
      <footer className="h-16 shrink-0 bg-[#12100E] border-t border-white/[0.08] px-5 flex items-center justify-between gap-4 relative">
        <div className="flex items-center gap-3 w-56 min-w-0">
          <img src={cur.thumbnail || DEMO_TRACKS[0].thumbnail} alt={cur.title} className="w-10 h-10 rounded-lg object-cover shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F5EFEA] truncate">{cur.title}</div>
            <div className="text-[10px] text-[#8D837B] truncate">{cur.artist}</div>
          </div>
          <button type="button" onClick={() => sendAction("like")} className="ml-1 text-[#9A9088] hover:text-rose-400 cursor-pointer">
            <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-rose-400 text-rose-400" : ""}`} />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => sendAction("shuffle")}
            title="Shuffle"
            className="text-[#9A9088] hover:text-[#F5EFEA] cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendAction("prev")}
            title="Previous"
            className="text-[#9A9088] hover:text-[#F5EFEA] cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendAction("toggle_pause")}
            title="Play / Pause"
            className="w-9 h-9 rounded-full bg-[#E8C4A8] hover:bg-[#f2d6bf] text-[#14100E] flex items-center justify-center cursor-pointer"
          >
            {state.paused ? <Play className="w-4 h-4 fill-current ml-0.5" /> : <Pause className="w-4 h-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => sendAction("skip")}
            title="Skip"
            className="text-[#9A9088] hover:text-[#F5EFEA] cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendAction("loop")}
            title="Loop"
            className={`cursor-pointer ${state.loop ? "text-[#E8C4A8]" : "text-[#9A9088] hover:text-[#F5EFEA]"}`}
          >
            <Repeat className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendAction("autoplay")}
            title="Autoplay"
            className={`cursor-pointer ${state.autoplay ? "text-emerald-400" : "text-[#9A9088] hover:text-[#F5EFEA]"}`}
          >
            <Zap className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => sendAction("stop")}
            title="Stop"
            className="text-rose-400 hover:text-rose-300 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>

        {/* Progress + Vertical Drag-and-Drop Volume Slider */}
        <div className="flex items-center gap-3 w-64 justify-end">
          <span className="text-[10px] text-[#8D837B]">{fmtTime(elapsedSec)}</span>
          <div
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setProgress(Math.round(((e.clientX - r.left) / r.width) * 100));
            }}
            className="w-28 h-1.5 rounded-full bg-white/10 cursor-pointer overflow-hidden"
          >
            <div className="h-full bg-[#E8C4A8] rounded-full" style={{ width: `${progress}%` }} />
          </div>
          <span className="text-[10px] text-[#8D837B]">{fmtTime(cur.duration || 210)}</span>

          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => setVolOpen((v) => !v)}
              title="Toggle Vertical Volume Slider"
              className="flex items-center gap-1 text-xs text-[#E8C4A8] hover:text-white cursor-pointer"
            >
              {state.volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span className="text-[10px] w-7 text-right">{state.volume}%</span>
            </button>

            {volOpen && (
              <div className="absolute bottom-11 right-0 z-50 w-11 py-3 px-2 rounded-2xl bg-[#1A1614] border border-white/15 shadow-2xl flex flex-col items-center gap-2">
                <span className="text-[9px] font-semibold text-[#E8C4A8]">{state.volume}%</span>
                <div
                  ref={sliderRef}
                  onPointerDown={(e) => {
                    draggingVol.current = true;
                    updateVolumeFromPointer(e.clientY, false);
                  }}
                  className="w-2.5 h-28 rounded-full bg-white/15 relative cursor-ns-resize touch-none"
                >
                  <div
                    className="absolute bottom-0 left-0 right-0 rounded-full bg-[#E8C4A8]"
                    style={{ height: `${state.volume}%` }}
                  />
                  <div
                    className="absolute left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white shadow border border-[#E8C4A8]"
                    style={{ bottom: `calc(${state.volume}% - 8px)` }}
                  />
                </div>
                <span className="text-[8px] text-[#8D837B] uppercase">Vol</span>
              </div>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
