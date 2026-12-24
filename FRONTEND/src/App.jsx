import { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";
const TEMP_LIMIT = 75;
const VIB_LIMIT = 7;

function Chart({ data, color, unit, limit }) {
  if (data.length < 2) return <p>Collecting data...</p>;
  const w = 460, h = 140, pad = 8;
  const min = Math.min(...data, limit), max = Math.max(...data, limit);
  const range = max - min || 1;
  const y = (v) => h - pad - ((v - min) / range) * (h - pad * 2);
  const points = data.map((v, i) =>
    `${pad + (i / (data.length - 1)) * (w - pad * 2)},${y(v)}`
  ).join(" ");
  return (
    <div>
      <svg width="100%" viewBox={`0 0 ${w} ${h}`}
           style={{ background: "#0b1220", borderRadius: 10 }}>
        <line x1={pad} x2={w - pad} y1={y(limit)} y2={y(limit)}
              stroke="#ef4444" strokeWidth="2" strokeDasharray="7 6" />
        <text x={w - pad - 4} y={y(limit) - 7} fill="#f87171"
              fontSize="14" fontWeight="800" textAnchor="end">
          LIMIT {limit}{unit}
        </text>
        <polyline points={points} fill="none" stroke={color} strokeWidth="3" />
      </svg>
      <div style={{ fontSize: 15, color: "#94a3b8", marginTop: 4,
                    fontWeight: 700, textAlign: "center" }}>
        min {Math.min(...data).toFixed(1)}{unit} · max {Math.max(...data).toFixed(1)}{unit}
      </div>
    </div>
  );
}

const TempIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
       stroke="#f97316" strokeWidth="2.2" strokeLinecap="round">
    <path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4.5 4.5 0 1 0 4 0z" />
    <circle cx="12" cy="18" r="1.6" fill="#f97316" stroke="none" />
  </svg>
);

const VibIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
       stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round">
    <path d="M3 10v4M7.5 6v12M12 3v18M16.5 6v12M21 10v4" />
  </svg>
);

const isBad = (s) => String(s || "").trim().toUpperCase() === "WARNING";
const showStatus = (s) => (isBad(s) ? "WARNING" : s);

const dangerScore = (m) => Math.max(
  Number(m.temperature) / TEMP_LIMIT,
  Number(m.vibration) / VIB_LIMIT
);

export default function App() {
  const [motors, setMotors] = useState([]);
  const [selected, setSelected] = useState("esp32_motor_01");
  const [rows, setRows] = useState([]);
  const [soundOn, setSoundOn] = useState(false);
  const [search, setSearch] = useState("");
  const [followDanger, setFollowDanger] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        setMotors(await (await fetch(`${API}/api/motors`)).json());
        setRows(await (await fetch(`${API}/api/motors/${selected}/history`)).json());
      } catch (e) { console.log("API offline", e); }
    };
    load();
    const id = setInterval(load, 2000);
    return () => clearInterval(id);
  }, [selected]);

  const bad = motors.filter((m) => isBad(m.status)).length;

  const playAlarm = () => {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [659.25, 880, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.22;
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.22);
    });
  };

  useEffect(() => {
    if (!soundOn || bad === 0) return;
    playAlarm();
    const id = setInterval(playAlarm, 3000);
    return () => clearInterval(id);
  }, [bad, soundOn]);

  const q = search.trim().toUpperCase();
  const visible = motors.filter((m) => {
    if (!q) return true;
    const name = m.device_id.replace("esp32_motor_", "MOTOR_").toUpperCase();
    const num = m.device_id.replace("esp32_motor_", "").replace(/^0+/, "");
    return name.includes(q) || num === q.replace(/^0+/, "") ||
           showStatus(m.status).toUpperCase().includes(q);
  });

  const sorted = [...visible].sort((a, b) =>
    dangerScore(b) - dangerScore(a) ||
    a.device_id.localeCompare(b.device_id));

  const mostDangerous = [...motors].sort((a, b) =>
    dangerScore(b) - dangerScore(a))[0];

  useEffect(() => {
    if (followDanger && mostDangerous &&
        mostDangerous.device_id !== selected) {
      setSelected(mostDangerous.device_id);
    }
  }, [followDanger, mostDangerous?.device_id]);

  const current = motors.find((m) => m.device_id === selected);
  const chronological = [...rows].reverse();

  return (
    <div className="page">
      <style>{`
        * { box-sizing: border-box; }
        html, body, #root {
          width: 100% !important;
          max-width: none !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #0b1220;
        }
        #root { text-align: center !important; }

        .page {
          background: #0b1220;
          color: #ffffff;
          min-height: 100vh;
          width: 100%;
          font-family: 'Segoe UI', Inter, Arial, Helvetica, sans-serif;
          font-weight: 600;
          letter-spacing: .4px;
          text-transform: uppercase;
          text-align: center;
          -webkit-font-smoothing: antialiased;
          -moz-osx-font-smoothing: grayscale;
          text-rendering: optimizeLegibility;
          padding: 28px 20px;
        }
        .page button, .page table, .page input {
          font-family: inherit;
          text-transform: uppercase;
          text-align: center;
        }

        @keyframes bounceAlarm {
          0%, 100% { transform: scale(1); box-shadow: 0 0 0 rgba(239,68,68,0); }
          50% { transform: scale(1.05); box-shadow: 0 0 25px rgba(239,68,68,.7); }
        }
        .warning-card { animation: bounceAlarm .6s ease-in-out infinite; }

        .main-title {
          text-align: center;
          font-size: clamp(32px, 5vw, 56px);
          font-weight: 900;
          letter-spacing: 1.5px;
          margin: 10px 0 16px;
          line-height: 1.15;
          background: linear-gradient(90deg, #38bdf8, #818cf8, #e879f9);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          filter: drop-shadow(0 4px 18px rgba(56,189,248,.35));
        }

        .summary {
          text-align: center;
          color: #e2e8f0;
          font-size: clamp(17px, 2.2vw, 22px);
          font-weight: 700;
          letter-spacing: .8px;
          margin: 0 0 6px;
        }

        .top-buttons {
          display: flex;
          justify-content: center;
          flex-wrap: wrap;
          gap: 16px;
          margin-top: 24px;
          margin-bottom: 32px;
        }
        .sound-btn {
          display: inline-flex; align-items: center; gap: 12px;
          border: none; cursor: pointer; color: #fff;
          font-size: 18px; font-weight: 800; letter-spacing: 1px;
          padding: 15px 36px; border-radius: 999px;
          transition: all .25s ease;
        }
        .sound-btn:hover { transform: translateY(-2px); filter: brightness(1.15); }
        .sound-btn:active { transform: scale(.97); }
        .sound-off {
          background: linear-gradient(135deg, #334155, #1e293b);
          box-shadow: 0 4px 14px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.12);
        }
        .sound-on {
          background: linear-gradient(135deg, #f87171, #dc2626);
          box-shadow: 0 6px 22px rgba(220,38,38,.55), inset 0 1px 0 rgba(255,255,255,.25);
        }
        .follow-on {
          background: linear-gradient(135deg, #f59e0b, #d97706);
          box-shadow: 0 6px 22px rgba(217,119,6,.5), inset 0 1px 0 rgba(255,255,255,.25);
        }
        .sound-dot {
          width: 12px; height: 12px; border-radius: 50%;
          background: #64748b; flex-shrink: 0;
        }
        .sound-on .sound-dot, .follow-on .sound-dot {
          background: #fff;
          box-shadow: 0 0 10px #fff;
          animation: pulseDot 1s ease-in-out infinite;
        }
        @keyframes pulseDot {
          0%, 100% { opacity: 1; }
          50% { opacity: .35; }
        }

        .layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 540px;
          gap: 18px;
          width: calc(100% - 40px);
          margin-left: 20px;
          margin-right: 20px;
          align-items: start;
        }

        .search-box {
          display: flex;
          align-items: center;
          gap: 12px;
          background: #1c2738;
          border: 2px solid #334155;
          border-radius: 999px;
          padding: 6px 10px 6px 22px;
          margin: 0 10px 8px;
          transition: border-color .2s ease, box-shadow .2s ease;
        }
        .search-box:focus-within {
          border-color: #38bdf8;
          box-shadow: 0 0 0 4px rgba(56,189,248,.18);
        }
        .search-input {
          flex: 1;
          min-width: 0;
          background: transparent;
          border: none;
          outline: none;
          color: #ffffff;
          font-size: 18px;
          font-weight: 800;
          letter-spacing: 1px;
          padding: 10px 0;
          text-align: center;
        }
        .search-input::placeholder { color: #64748b; text-align: center; }
        .search-clear {
          border: none;
          cursor: pointer;
          background: #334155;
          color: #ffffff;
          font-size: 15px;
          font-weight: 900;
          letter-spacing: 1px;
          padding: 10px 20px;
          border-radius: 999px;
        }
        .search-clear:hover { background: #475569; }
        .search-count {
          color: #94a3b8;
          font-size: 15px;
          font-weight: 800;
          letter-spacing: 1px;
          margin: 0 10px 14px;
          text-align: center;
        }
        .no-results {
          color: #94a3b8;
          font-size: 20px;
          font-weight: 800;
          letter-spacing: 1px;
          text-align: center;
          padding: 50px 0;
        }

        .motors-grid {
          display: grid;
          gap: 26px;
          padding: 10px;
          grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
          grid-auto-rows: 1fr;
        }

        .motor-card {
          position: relative;
          background: #1c2738;
          border-radius: 14px;
          padding: 18px 16px;
          text-align: center;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          height: 100%;
          color: #ffffff;
        }
        .rank-badge {
          position: absolute;
          top: 10px;
          left: 10px;
          background: #334155;
          color: #ffffff;
          font-size: 13px;
          font-weight: 900;
          letter-spacing: .5px;
          padding: 4px 10px;
          border-radius: 999px;
        }
        .rank-first {
          background: #dc2626;
          box-shadow: 0 0 14px rgba(220,38,38,.7);
        }
        .motor-name {
          font-size: 20px; color: #ffffff;
          font-weight: 900; letter-spacing: 1px;
          margin-bottom: 12px;
          white-space: nowrap;
          height: 26px;
          line-height: 26px;
          text-align: center;
        }
        .motor-row {
          display: grid;
          grid-template-columns: 82px 1fr;
          align-items: center;
          width: 100%;
          font-size: 17px;
          height: 30px;
          white-space: nowrap;
          overflow: hidden;
        }
        .motor-label {
          color: #cbd5e1;
          font-weight: 800;
          letter-spacing: .8px;
          text-align: center;
          white-space: nowrap;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
        }
        .motor-label svg { flex-shrink: 0; }
        .motor-value {
          font-weight: 900;
          color: #ffffff;
          text-align: center;
          white-space: nowrap;
          font-variant-numeric: tabular-nums;
        }
        .danger-line {
          font-size: 15px;
          font-weight: 900;
          letter-spacing: 1px;
          height: 24px;
          line-height: 24px;
          white-space: nowrap;
          text-align: center;
        }
        .motor-status {
          font-weight: 900;
          font-size: 16px;
          letter-spacing: 1.2px;
          margin-top: auto;
          padding-top: 8px;
          height: 32px;
          line-height: 24px;
          white-space: nowrap;
          text-align: center;
        }

        .ai-solution {
          margin-top: 10px;
          padding: 10px;
          width: 100%;
          background: rgba(245, 158, 11, .12);
          border: 1px solid rgba(245, 158, 11, .5);
          border-radius: 10px;
          color: #fde68a;
          font-size: 13px;
          font-weight: 700;
          line-height: 1.6;
          letter-spacing: .3px;
          text-transform: none;
          text-align: left;
        }
        .ai-title {
          color: #fbbf24;
          font-weight: 900;
          font-size: 13px;
          letter-spacing: 1px;
          text-transform: uppercase;
          margin-bottom: 4px;
        }

        .detail-panel {
          background: #1c2738;
          border-radius: 16px;
          padding: 26px;
          position: sticky;
          top: 16px;
          color: #ffffff;
          min-width: 0;
          text-align: center;
        }
        .detail-title {
          margin: 0;
          font-size: clamp(30px, 3.5vw, 42px);
          font-weight: 900;
          letter-spacing: 1px;
          color: #ffffff;
          text-align: center;
        }
        .detail-current {
          font-weight: 900;
          font-size: 21px;
          letter-spacing: .6px;
          text-align: center;
        }
        .detail-panel h4 {
          font-size: 20px;
          font-weight: 900;
          letter-spacing: 1px;
          color: #ffffff;
          margin: 22px 0 10px;
          text-align: center;
        }

        .table-wrap { overflow-x: auto; }
        .readings-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 18px;
          color: #ffffff;
          text-align: center;
        }
        .readings-table th {
          text-align: center;
          color: #cbd5e1;
          font-size: 14px;
          font-weight: 900;
          letter-spacing: 1.2px;
          padding: 10px 8px;
          border-bottom: 2px solid #334155;
        }
        .readings-table td {
          text-align: center;
          padding: 13px 8px;
          border-bottom: 1px solid #263449;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .readings-table tbody tr:hover { background: rgba(56,189,248,.06); }

        @media (max-width: 1150px) {
          .layout { grid-template-columns: 1fr; }
          .detail-panel { position: static; }
        }
        @media (max-width: 640px) {
          .page { padding: 20px 10px; }
          .layout { width: calc(100% - 16px); margin-left: 8px; margin-right: 8px; }
          .motors-grid {
            gap: 18px; padding: 6px;
            grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
          }
          .motor-name { font-size: 17px; }
          .motor-row { font-size: 15px; grid-template-columns: 74px 1fr; }
          .sound-btn { font-size: 16px; padding: 13px 28px; }
          .search-input { font-size: 16px; }
          .detail-panel { padding: 18px; }
          .readings-table { font-size: 16px; }
        }
      `}</style>

      <h1 className="main-title">⚙️ Predictive Maintenance</h1>
      <p className="summary">
        {motors.length} motors · <span style={{ color: "#f87171", fontWeight: 900 }}>{bad} WARNING</span> ·{" "}
        <span style={{ color: "#4ade80", fontWeight: 900 }}>{motors.length - bad} NORMAL</span>
      </p>
      <div className="top-buttons">
        <button className={`sound-btn ${soundOn ? "sound-on" : "sound-off"}`}
                onClick={() => { setSoundOn(!soundOn); if (!soundOn) playAlarm(); }}>
          <span className="sound-dot"></span>
          {soundOn ? "🔊 Alarm ON" : "🔇 Alarm OFF"}
        </button>
        <button className={`sound-btn ${followDanger ? "follow-on" : "sound-off"}`}
                onClick={() => setFollowDanger(!followDanger)}>
          <span className="sound-dot"></span>
          {followDanger ? "🎯 Follow Danger ON" : "🎯 Follow Danger OFF"}
        </button>
      </div>

      <div className="layout">
        <div>
          <div className="search-box">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"
                 stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.8-3.8" />
            </svg>
            <input className="search-input"
                   value={search}
                   onChange={(e) => setSearch(e.target.value)}
                   placeholder="SEARCH MOTOR NUMBER OR WARNING" />
            {search && (
              <button className="search-clear" onClick={() => setSearch("")}>
                CLEAR
              </button>
            )}
          </div>
          <p className="search-count">
            SHOWING {sorted.length} OF {motors.length} MOTORS · BIGGEST DANGER FIRST
          </p>

          {sorted.length === 0 ? (
            <p className="no-results">NO MOTOR FOUND</p>
          ) : (
            <div className="motors-grid">
              {sorted.map((m, i) => (
                <div key={m.device_id}
                     className={`motor-card ${isBad(m.status) ? "warning-card" : ""}`}
                     onClick={() => { setSelected(m.device_id); setFollowDanger(false); }}
                     style={{ border: m.device_id === selected ? "2px solid #3b82f6"
                                    : isBad(m.status) ? "2px solid #ef4444"
                                    : "2px solid transparent" }}>
                  <span className={`rank-badge ${i === 0 ? "rank-first" : ""}`}>
                    #{i + 1}
                  </span>
                  <div className="motor-name">
                    {m.device_id.replace("esp32_motor_", "MOTOR_")}
                  </div>
                  <div className="motor-row">
                    <span className="motor-label"><TempIcon />Temp</span>
                    <span className="motor-value">{Number(m.temperature).toFixed(2)} °C</span>
                  </div>
                  <div className="motor-row">
                    <span className="motor-label"><VibIcon />Vib</span>
                    <span className="motor-value">{Number(m.vibration).toFixed(2)} mm/s</span>
                  </div>
                  <div className="danger-line"
                       style={{ color: dangerScore(m) >= 1 ? "#f87171"
                                     : dangerScore(m) >= 0.85 ? "#fbbf24" : "#94a3b8" }}>
                    DANGER {Math.round(dangerScore(m) * 100)}%
                  </div>
                  <div className="motor-status"
                       style={{ color: isBad(m.status) ? "#f87171" : "#4ade80" }}>
                    {showStatus(m.status)}
                  </div>
                  {isBad(m.status) && (
                    <div className="ai-solution">
                      <div className="ai-title">🤖 AI Solution</div>
                      {m.diagnosis || m.ai_diagnosis || m.solution || "AI is analyzing the fault..."}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="detail-panel">
          <h2 className="detail-title">
            {selected.replace("esp32_motor_", "MOTOR_")}
          </h2>
          {current && (
            <p className="detail-current"
               style={{ color: isBad(current.status) ? "#f87171" : "#4ade80" }}>
              {Number(current.temperature).toFixed(2)} °C · {Number(current.vibration).toFixed(2)} mm/s · {showStatus(current.status)}
              <br />
              DANGER {Math.round(dangerScore(current) * 100)}%
            </p>
          )}

          <h4>Temperature</h4>
          <Chart data={chronological.map((r) => r.temperature)}
                 color="#f97316" unit=" °C" limit={TEMP_LIMIT} />

          <h4>Vibration</h4>
          <Chart data={chronological.map((r) => r.vibration)}
                 color="#38bdf8" unit=" mm/s" limit={VIB_LIMIT} />

          <h4>Latest Readings</h4>
          <div className="table-wrap">
            <table className="readings-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Temp</th>
                  <th>Vibration</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 8).map((r, i) => (
                  <tr key={i}>
                    <td style={{ color: "#e2e8f0" }}>
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </td>
                    <td style={{ fontWeight: 900 }}>{Number(r.temperature).toFixed(2)} °C</td>
                    <td>{Number(r.vibration).toFixed(2)} mm/s</td>
                    <td style={{ fontWeight: 900,
                                 color: isBad(r.status) ? "#f87171" : "#4ade80" }}>
                      {showStatus(r.status)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}