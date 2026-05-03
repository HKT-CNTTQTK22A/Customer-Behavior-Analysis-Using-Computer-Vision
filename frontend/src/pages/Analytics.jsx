import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip,
  LineChart, Line, CartesianGrid, ResponsiveContainer, Legend
} from "recharts";
import { TrendingUp, Users, Zap, MapPin, Clock, Download, Eye, EyeOff, Loader2, AlertCircle } from "lucide-react";
import { getAnalytics, exportJsonUrl } from "../lib/api";
import { useSession } from "../context/SessionContext";

const PIE_COLORS = ["#00d4ff", "#00e676", "#ffab00", "#c77dff", "#0080ff", "#ff6b6b"];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#141820] border border-[#1e2530] rounded-lg px-3 py-2 text-xs">
      <p className="text-white font-medium mb-1">{label || payload[0]?.name}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>{p.name}: {p.value}</p>
      ))}
    </div>
  );
};

export default function Analytics() {
  const { runId } = useSession();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showUnknown, setShowUnknown] = useState(false);

  useEffect(() => {
    if (!runId) return;
    setLoading(true);
    getAnalytics(runId)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.response?.data?.detail || "Failed to load analytics"))
      .finally(() => setLoading(false));
  }, [runId]);

  if (!runId) return (
    <div className="flex flex-col items-center justify-center h-64 text-[#4a5568]">
      <AlertCircle size={32} className="mb-3" />
      <p className="text-sm">No analysis run. Complete a run first.</p>
    </div>
  );

  if (loading) return (
    <div className="flex items-center justify-center h-64 gap-3 text-[#4a5568]">
      <Loader2 size={20} className="animate-spin" /> Loading analytics...
    </div>
  );

  if (error) return (
    <div className="bg-[#ff3d7110] border border-[#ff3d7130] rounded-xl p-4 text-sm text-[#ff3d71]">{error}</div>
  );

  if (!data) return null;

  const actionDist = Object.entries(data.action_distribution || {})
    .filter(([k]) => showUnknown || k !== "Other/Unknown")
    .map(([name, value], i) => ({ name, value, color: PIE_COLORS[i % PIE_COLORS.length] }));

  const roiData = Object.entries(data.roi_interaction_count || {}).map(([name, count]) => ({ name, count }));
  const timelineData = (data.timeline || []).map((t) => ({ time: `${t.time_bin}s`, events: t.count }));

  const stats = [
    { label: "Total Customers", value: data.total_customers, icon: Users, color: "#00d4ff" },
    { label: "Total Interactions", value: data.total_interactions, icon: Zap, color: "#00e676" },
    { label: "Most Active Zone", value: data.most_active_zone, icon: MapPin, color: "#ffab00" },
    { label: "Avg Dwell Time", value: `${data.avg_dwell_time}s`, icon: Clock, color: "#c77dff" },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display font-bold text-2xl text-white">Analytics</h1>
          <p className="text-[#8892a4] text-sm mt-1">Behavioral insights from the analysis run.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => setShowUnknown((v) => !v)}
            className="flex items-center gap-2 px-3 py-2 bg-[#141820] border border-[#1e2530] hover:border-[#00d4ff40] text-xs text-white rounded-lg transition-all"
          >
            {showUnknown ? <EyeOff size={13} /> : <Eye size={13} />}
            {showUnknown ? "Hide" : "Show"} Unknown
          </button>
          <a
            href={exportJsonUrl(runId)}
            download
            className="flex items-center gap-2 px-3 py-2 bg-[#00d4ff] hover:bg-[#00b8db] text-[#0a0c10] font-bold text-xs rounded-lg transition-all"
          >
            <Download size={13} /> Export Report
          </a>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-[#141820] border border-[#1e2530] rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono text-[#4a5568] uppercase tracking-wider">{s.label}</span>
              <s.icon size={14} style={{ color: s.color }} />
            </div>
            <p className="font-display font-bold text-2xl text-white">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-2 gap-5">
        {/* Pie — action distribution */}
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-5">
          <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-4">Action Distribution</p>
          {actionDist.length === 0 ? (
            <p className="text-center text-[#4a5568] text-sm py-10">No data</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={actionDist} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}>
                  {actionDist.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  formatter={(value) => <span className="text-xs text-[#8892a4]">{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Bar — ROI interactions */}
        <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-5">
          <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-4">Zone Interactions</p>
          {roiData.length === 0 ? (
            <p className="text-center text-[#4a5568] text-sm py-10">No ROI data</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={roiData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e2530" />
                <XAxis dataKey="name" tick={{ fill: "#4a5568", fontSize: 11 }} />
                <YAxis tick={{ fill: "#4a5568", fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="count" fill="#00d4ff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Timeline */}
      <div className="bg-[#141820] border border-[#1e2530] rounded-xl p-5">
        <p className="text-xs font-mono text-[#4a5568] uppercase tracking-wider mb-4">Activity Timeline (10s bins)</p>
        {timelineData.length === 0 ? (
          <p className="text-center text-[#4a5568] text-sm py-10">No timeline data</p>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={timelineData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e2530" />
              <XAxis dataKey="time" tick={{ fill: "#4a5568", fontSize: 11 }} />
              <YAxis tick={{ fill: "#4a5568", fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Line
                type="monotone" dataKey="events" stroke="#00e676"
                strokeWidth={2} dot={{ fill: "#00e676", r: 3 }} activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
