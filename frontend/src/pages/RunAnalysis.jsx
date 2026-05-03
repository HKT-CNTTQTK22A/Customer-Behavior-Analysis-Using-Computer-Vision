import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  Play, Loader2, CheckCircle, XCircle, AlertCircle,
  BarChart2, TrendingUp, Terminal, Settings
} from "lucide-react";
import { startAnalysis, getAnalysisStatus, getAnalysisLogs } from "../lib/api";
import { useSession } from "../context/SessionContext";

const STATUS_CONFIG = {
  pending:   { color: "text-[#ffab00]", bg: "bg-[#ffab0020]", label: "Queued" },
  running:   { color: "text-[#00d4ff]", bg: "bg-[#00d4ff20]", label: "Running" },
  completed: { color: "text-[#00e676]", bg: "bg-[#00e67620]", label: "Completed" },
  failed:    { color: "text-[#ff3d71]", bg: "bg-[#ff3d7120]", label: "Failed" },
};

export default function RunAnalysis() {
  const navigate = useNavigate();
  const { videoId, videoMeta, runId, setRunId } = useSession();
  const [status, setStatus] = useState(null);
  const [logs, setLogs] = useState([]);
  const [processN, setProcessN] = useState(2);
  const [error, setError] = useState("");
  const logsEndRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    return () => clearInterval(pollRef.current);
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  const startPoll = (id) => {
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const [sRes, lRes] = await Promise.all([
          getAnalysisStatus(id),
          getAnalysisLogs(id),
        ]);
        setStatus(sRes.data);
        setLogs(lRes.data || []);
        if (["completed", "failed"].includes(sRes.data.status)) {
          clearInterval(pollRef.current);
        }
      } catch {}
    }, 2000);
  };

  const handleStart = async () => {
    if (!videoId) { setError("No video selected."); return; }
    try {
      setError("");
      const res = await startAnalysis(videoId, processN);
      const rid = res.data.run_id;
      setRunId(rid);
      setStatus({ run_id: rid, status: "pending", progress: 0, message: "Queued" });
      setLogs([]);
      startPoll(rid);
    } catch (e) {
      setError(e.response?.data?.detail || "Failed to start analysis");
    }
  };

  const pct = status ? Math.round((status.progress || 0) * 100) : 0;
  const cfg = STATUS_CONFIG[status?.status] || STATUS_CONFIG.pending;
  const isRunning = status?.status === "running" || status?.status === "pending";

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="font-display font-bold text-2xl text-white">Run Analysis</h1>
        <p className="text-[#8892a4] text-sm mt-1">Execute the YOLOv8-pose + action recognition pipeline.</p>
      </div>

      {/* Config card */}
      <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 mb-1">
          <Settings size={14} className="text-[#4a5568]" />
          <span className="text-xs font-mono text-[#4a5568] uppercase tracking-wider">Configuration</span>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-[#4a5568] mb-1">Video</p>
            <p className="text-sm text-white font-mono truncate">
              {videoMeta?.filename || videoId?.slice(0, 16) || "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#4a5568] mb-1">Process every N frames</p>
            <select
              value={processN}
              onChange={(e) => setProcessN(Number(e.target.value))}
              disabled={isRunning}
              className="bg-[#0f1318] border border-[#1e2530] text-white text-sm rounded-lg px-3 py-1.5 outline-none focus:border-[#00d4ff44] disabled:opacity-50"
            >
              <option value={1}>Every frame (slow)</option>
              <option value={2}>Every 2nd frame (default)</option>
              <option value={3}>Every 3rd frame (fast)</option>
              <option value={5}>Every 5th frame (fastest)</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-sm text-[#ff3d71] bg-[#ff3d7110] px-3 py-2 rounded-lg">
            <AlertCircle size={14} /> {error}
          </div>
        )}

        <button
          onClick={handleStart}
          disabled={!videoId || isRunning}
          className="w-full flex items-center justify-center gap-2 py-3 bg-[#00d4ff] hover:bg-[#00b8db] disabled:opacity-40 disabled:cursor-not-allowed text-[#0a0c10] font-display font-bold rounded-xl transition-all"
        >
          {isRunning ? (
            <><Loader2 size={16} className="animate-spin" /> Processing...</>
          ) : (
            <><Play size={16} /> Start Analysis</>
          )}
        </button>
      </div>

      {/* Progress */}
      {status && (
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-mono px-2 py-1 rounded ${cfg.bg} ${cfg.color}`}>
              {cfg.label}
            </span>
            <span className="text-xs font-mono text-[#4a5568]">
              {status.current_frame?.toLocaleString()} / {status.total_frames?.toLocaleString()} frames
            </span>
          </div>

          <div>
            <div className="flex justify-between text-xs text-[#4a5568] mb-1.5">
              <span>{status.message}</span>
              <span>{pct}%</span>
            </div>
            <div className="w-full h-2 bg-[#1e2530] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  status.status === "completed" ? "bg-[#00e676]" :
                  status.status === "failed" ? "bg-[#ff3d71]" : "bg-[#00d4ff]"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          {status.fps_processing > 0 && (
            <p className="text-xs text-[#4a5568] font-mono">
              Processing speed: {status.fps_processing} fps
            </p>
          )}

          {status.status === "failed" && status.error && (
            <div className="bg-[#ff3d7110] border border-[#ff3d7120] rounded-lg p-3">
              <p className="text-xs text-[#ff3d71] font-mono whitespace-pre-wrap break-all">{status.error?.slice(0, 300)}</p>
            </div>
          )}

          {status.status === "completed" && (
            <div className="flex gap-3">
              <button
                onClick={() => navigate("/results")}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#00d4ff] hover:bg-[#00b8db] text-[#0a0c10] font-bold text-sm rounded-lg transition-all"
              >
                <BarChart2 size={14} /> View Results
              </button>
              <button
                onClick={() => navigate("/analytics")}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-[#141820] border border-[#1e2530] hover:border-[#00d4ff40] text-white text-sm rounded-lg transition-all"
              >
                <TrendingUp size={14} /> Analytics
              </button>
            </div>
          )}
        </div>
      )}

      {/* Logs */}
      {logs.length > 0 && (
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[#1e2530]">
            <Terminal size={13} className="text-[#4a5568]" />
            <span className="text-xs font-mono text-[#4a5568] uppercase tracking-wider">Pipeline Logs</span>
          </div>
          <div className="p-3 h-48 overflow-y-auto font-mono text-xs space-y-1">
            {logs.map((log, i) => (
              <div key={i} className="flex gap-3">
                <span className="text-[#2a3444] flex-shrink-0">
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
                <span className={
                  log.level === "ERROR" ? "text-[#ff3d71]" :
                  log.level === "WARN"  ? "text-[#ffab00]" :
                  "text-[#8892a4]"
                }>
                  [{log.level}]
                </span>
                <span className="text-[#c8d0e0]">{log.message}</span>
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </div>
      )}
    </div>
  );
}
