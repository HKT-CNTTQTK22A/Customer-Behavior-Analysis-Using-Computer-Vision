import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Film, List, Search, Filter, Download, TrendingUp,
  ChevronDown, AlertCircle, Loader2, Clock, User, MapPin
} from "lucide-react";
import { getResults, getEvents, getAnnotatedVideoUrl, getSnapshotUrl, exportCsvUrl } from "../lib/api";
import { useSession } from "../context/SessionContext";

const LABEL_COLORS = {
  "Reach to Shelf":     "#00d4ff",
  "Hand in Shelf":      "#00e676",
  "Retract from Shelf": "#ffab00",
  "Inspect Product":    "#c77dff",
  "Inspect Shelf":      "#0080ff",
  "Other/Unknown":      "#4a5568",
};

export default function Results() {
  const navigate = useNavigate();
  const { runId } = useSession();
  const videoRef = useRef(null);
  const [results, setResults] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [filterLabel, setFilterLabel] = useState("All");
  const [filterZone, setFilterZone] = useState("All");
  const [minConf, setMinConf] = useState(0);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 20;

  useEffect(() => {
    if (!runId) return;
    setLoading(true);
    Promise.all([getResults(runId), getEvents(runId)])
      .then(([rRes, eRes]) => {
        setResults(rRes.data);
        setEvents(eRes.data || []);
      })
      .catch((e) => setError(e.response?.data?.detail || "Failed to load results"))
      .finally(() => setLoading(false));
  }, [runId]);

  const allLabels = ["All", ...new Set(events.map((e) => e.label))];
  const allZones = ["All", ...new Set(events.map((e) => e.roi_name || "Outside Shelf"))];

  const filtered = events.filter((ev) => {
    if (filterLabel !== "All" && ev.label !== filterLabel) return false;
    if (filterZone !== "All" && (ev.roi_name || "Outside Shelf") !== filterZone) return false;
    if (ev.confidence < minConf / 100) return false;
    return true;
  });

  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  const seekTo = (time) => {
    if (videoRef.current) videoRef.current.currentTime = time;
  };

  const handleExportCsv = () => {
    if (!runId) return;
    window.open(exportCsvUrl(runId), "_blank");
  };

  if (!runId) return (
    <div className="flex flex-col items-center justify-center h-64 text-[#4a5568]">
      <AlertCircle size={32} className="mb-3" />
      <p className="text-sm">No analysis run selected. Run an analysis first.</p>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl text-white">Results</h1>
          <p className="text-[#8892a4] text-sm mt-1">
            {results ? `${results.total_events} events · ${results.total_tracks} tracks` : "Loading..."}
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-4 py-2 bg-[#141820] border border-[#1e2530] hover:border-[#00d4ff40] text-sm text-white rounded-lg transition-all"
          >
            <Download size={14} /> Export CSV
          </button>
          <button
            onClick={() => navigate("/analytics")}
            className="flex items-center gap-2 px-4 py-2 bg-[#00d4ff] hover:bg-[#00b8db] text-[#0a0c10] font-bold text-sm rounded-lg transition-all"
          >
            <TrendingUp size={14} /> Analytics
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center gap-3 text-[#4a5568] py-12 justify-center">
          <Loader2 size={20} className="animate-spin" />
          <span>Loading results...</span>
        </div>
      )}

      {error && (
        <div className="bg-[#ff3d7110] border border-[#ff3d7130] rounded-xl p-4 text-sm text-[#ff3d71]">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="grid grid-cols-5 gap-5">
          {/* Video player */}
          <div className="col-span-2 space-y-4">
            <div className="bg-[#141820] border border-[#1e2530] rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1e2530]">
                <Film size={13} className="text-[#4a5568]" />
                <span className="text-xs font-mono text-[#4a5568]">ANNOTATED VIDEO</span>
              </div>
              {results?.status === "completed" ? (
                <video
                  ref={videoRef}
                  src={getAnnotatedVideoUrl(runId)}
                  controls
                  className="w-full bg-black"
                />
              ) : (
                <div className="h-40 flex items-center justify-center text-[#4a5568] text-sm">
                  {results?.status === "running" ? "Processing..." : "Video not ready"}
                </div>
              )}
            </div>

            {/* Summary */}
            {results && (
              <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-4">
                <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-3">Summary</p>
                <div className="space-y-2">
                  {[
                    ["Run ID", runId.slice(0, 12) + "..."],
                    ["Status", results.status],
                    ["Events", results.total_events],
                    ["Tracks", results.total_tracks],
                    ["FPS", results.fps?.toFixed(1)],
                    ["Resolution", results.frame_w ? `${results.frame_w}×${results.frame_h}` : "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between">
                      <span className="text-xs text-[#4a5568]">{k}</span>
                      <span className="text-xs font-mono text-white">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Event log */}
          <div className="col-span-3 bg-[#141820] border border-[#1e2530] rounded-xl flex flex-col">
            {/* Filters */}
            <div className="px-4 py-3 border-b border-[#1e2530] space-y-2">
              <div className="flex items-center gap-2">
                <Filter size={13} className="text-[#4a5568]" />
                <span className="text-xs font-mono text-[#4a5568] uppercase tracking-wider">Filters</span>
              </div>
              <div className="flex gap-2 flex-wrap">
                <select
                  value={filterLabel}
                  onChange={(e) => { setFilterLabel(e.target.value); setPage(0); }}
                  className="bg-[#0f1318] border border-[#1e2530] text-white text-xs rounded px-2 py-1.5 outline-none"
                >
                  {allLabels.map((l) => <option key={l}>{l}</option>)}
                </select>
                <select
                  value={filterZone}
                  onChange={(e) => { setFilterZone(e.target.value); setPage(0); }}
                  className="bg-[#0f1318] border border-[#1e2530] text-white text-xs rounded px-2 py-1.5 outline-none"
                >
                  {allZones.map((z) => <option key={z}>{z}</option>)}
                </select>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#4a5568]">Min conf:</span>
                  <input
                    type="range" min={0} max={100} value={minConf}
                    onChange={(e) => { setMinConf(Number(e.target.value)); setPage(0); }}
                    className="w-20 accent-[#00d4ff]"
                  />
                  <span className="text-xs font-mono text-[#00d4ff] w-8">{minConf}%</span>
                </div>
              </div>
              <p className="text-xs text-[#4a5568]">
                {filtered.length} events · click row to seek video
              </p>
            </div>

            {/* Table */}
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#0f1318] border-b border-[#1e2530]">
                  <tr>
                    {["Time", "Track", "Action", "Conf", "Zone", "Dur"].map((h) => (
                      <th key={h} className="text-left px-3 py-2 text-[#4a5568] font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((ev) => (
                    <tr
                      key={ev.event_id}
                      onClick={() => seekTo(ev.start_time)}
                      className="border-b border-[#1e2530] hover:bg-[#1e2530] cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2 font-mono text-[#8892a4]">{ev.start_time?.toFixed(1)}s</td>
                      <td className="px-3 py-2 text-[#4a5568]">#{ev.track_id}</td>
                      <td className="px-3 py-2">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-medium"
                          style={{
                            color: LABEL_COLORS[ev.label] || "#fff",
                            backgroundColor: (LABEL_COLORS[ev.label] || "#fff") + "22",
                          }}
                        >
                          {ev.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono text-[#8892a4]">{Math.round(ev.confidence * 100)}%</td>
                      <td className="px-3 py-2 text-[#8892a4] truncate max-w-[80px]">{ev.roi_name || "—"}</td>
                      <td className="px-3 py-2 font-mono text-[#4a5568]">{ev.duration?.toFixed(1)}s</td>
                    </tr>
                  ))}
                  {paginated.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-10 text-[#4a5568]">No events match the current filters.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#1e2530]">
                <button
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="text-xs text-[#00d4ff] disabled:text-[#4a5568] disabled:cursor-not-allowed"
                >
                  ← Prev
                </button>
                <span className="text-xs text-[#4a5568]">Page {page + 1} / {totalPages}</span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page === totalPages - 1}
                  className="text-xs text-[#00d4ff] disabled:text-[#4a5568] disabled:cursor-not-allowed"
                >
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
