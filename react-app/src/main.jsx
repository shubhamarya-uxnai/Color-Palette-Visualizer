import React, { useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@ba-design-system/react/styles.css";
import "../../type.css";
import "./styles.css";
import { ActionButton, Dialog, Header, IconAction, Loader, Select, UpdatesDialog } from "./ui/components";
import { normalizeHex, metadata, extractFile, modeInfo, position, project, distance, hsl } from "./engine";

const uid = () => crypto.randomUUID();
const groupColor = (group, colors) => colors.filter(c => c.group === group).slice().sort((a, b) => hsl(b.hex).s - hsl(a.hex).s)[0]?.hex || "#7d8cff";
const initialAngles = { x: -36, y: 41, z: 0 };
const rgbAxes = [
  { label: "R", to: { x: .5, y: -.5, z: -.5 }, tip: { x: .58, y: -.5, z: -.5 }, color: "#dc4c4c" },
  { label: "G", to: { x: -.5, y: .5, z: -.5 }, tip: { x: -.5, y: .58, z: -.5 }, color: "#3a9d5d" },
  { label: "B", to: { x: -.5, y: -.5, z: .5 }, tip: { x: -.5, y: -.5, z: .58 }, color: "#3b82f6" },
];
function Group({ title, children }) { return <section className="grp"><h3>{title}</h3><div className="grpbody">{children}</div></section>; }
function Plot({ colors, mode, angles, setAngles, zoom, setZoom, anchor, setAnchor, setHover, active }) {
  const drag = useRef(null);
  const points = useMemo(() => colors.map(c => ({ ...c, coord: position(c, mode) })).map(c => ({ ...c, screen: project(c.coord, angles, zoom) })).sort((a, b) => a.screen.z - b.screen.z), [colors, mode, angles, zoom]);
  const byId = points.find(p => p.id === anchor);
  const lines = [], labels = [];
  const addLine = (a, b, key, stroke = "var(--graph-line)", width = 1.35, opacity = 1) => { const p = project(a, angles, zoom), q = project(b, angles, zoom); lines.push(<line key={key} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={stroke} strokeWidth={width} strokeOpacity={opacity} />); };
  const addRing = (radius, y, keyPrefix, stroke, width) => { for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2, b = (i + 1) / 90 * Math.PI * 2; addLine({ x: Math.cos(a) * radius, y, z: Math.sin(a) * radius }, { x: Math.cos(b) * radius, y, z: Math.sin(b) * radius }, `${keyPrefix}-${i}`, stroke, width); } };
  const addLabel = (pt, text, key, className = "guide-label", fill) => { const p = project(pt, angles, zoom); labels.push(<text key={key} className={className} x={p.x} y={p.y} fill={fill}>{text}</text>); };
  if (active) {
    if (mode === "rgb") {
      for (const a of [-.5, .5]) for (const b of [-.5, .5]) { addLine({ x: a, y: b, z: -.5 }, { x: a, y: b, z: .5 }, `z${a}${b}`, "var(--graph-line)", 1.35); addLine({ x: a, y: -.5, z: b }, { x: a, y: .5, z: b }, `y${a}${b}`, "var(--graph-line)", 1.35); addLine({ x: -.5, y: a, z: b }, { x: .5, y: a, z: b }, `x${a}${b}`, "var(--graph-line)", 1.35); }
      const origin = { x: -.5, y: -.5, z: -.5 };
      for (const axis of rgbAxes) {
        addLine(origin, axis.to, `axis-${axis.label}`, axis.color, 2, .85);
        addLabel(axis.tip, axis.label, `lbl-${axis.label}`, "axis-label", axis.color);
      }
    } else {
      for (const radius of [.2, .35, .5, .65]) addRing(radius, -.5, `bot-${radius}`, radius === .65 ? "var(--graph-line)" : "var(--graph-line-subtle)", 1.25);
      addRing(.65, 0, "mid", "var(--graph-line)", 1.15);
      addRing(.65, .5, "top", "var(--graph-line)", 1.15);
      addLine({ x: 0, y: -.5, z: 0 }, { x: 0, y: .5, z: 0 }, "v-axis", "var(--graph-line-strong)", 1.6);
      for (let i = 0; i < 4; i++) {
        const theta = i * Math.PI / 2, rx = Math.cos(theta) * .65, rz = Math.sin(theta) * .65;
        addLine({ x: rx, y: -.5, z: rz }, { x: rx, y: .5, z: rz }, `rib-${i}`, "var(--graph-line-subtle)", 1.15);
        addLine({ x: 0, y: -.5, z: 0 }, { x: rx, y: -.5, z: rz }, `spoke-${i}`, "var(--graph-line-subtle)", 1.15);
      }
      const verticalAxis = mode === "hsl" ? "L" : "T", radialAxis = mode === "hsl" ? "S" : "C";
      addLabel({ x: 0, y: .58, z: 0 }, `${verticalAxis} 100`, "lbl-top", "guide-label axis-label");
      addLabel({ x: 0, y: -.58, z: 0 }, `${verticalAxis} 0`, "lbl-bot", "guide-label axis-label");
      addLabel({ x: .74, y: -.5, z: 0 }, `${radialAxis} · Hue`, "lbl-rad", "guide-label axis-label");
    }
    if (byId) for (const p of points.filter(p => p.id !== anchor)) lines.push(<line key={`d-${p.id}`} x1={byId.screen.x} y1={byId.screen.y} x2={p.screen.x} y2={p.screen.y} stroke={p.hex} strokeWidth={Math.max(1, 4 - distance(byId.coord, p.coord) * 2)} opacity={Math.max(.16, 1 - distance(byId.coord, p.coord) / 1.35)} />);
  }
  return <svg id="stage" viewBox="0 0 1000 700" role="img" aria-label="3D color palette visualization" onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, angles }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={e => { if (!drag.current) return; setAngles({ ...drag.current.angles, x: Math.max(-83, Math.min(83, drag.current.angles.x + (e.clientY - drag.current.y) / 3.14)), y: drag.current.angles.y + (e.clientX - drag.current.x) / 3.14 }); }} onPointerUp={() => drag.current = null} onPointerCancel={() => drag.current = null} onWheel={e => setZoom(z => Math.max(.62, Math.min(1.9, z + (e.deltaY > 0 ? -.08 : .08))))}>
    {lines}
    {labels}
    {active && points.map((p, i) => <g key={p.id} role="button" tabIndex="0" aria-label={`${p.name}, ${p.hex}`} onMouseEnter={() => setHover(p)} onFocus={() => setHover(p)} onClick={() => setAnchor(p.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAnchor(p.id); } }} style={{ cursor: "pointer" }}><circle cx={p.screen.x} cy={p.screen.y} r="18" fill="transparent" /><circle cx={p.screen.x} cy={p.screen.y} r={p.id === anchor ? 17 : 12} fill="var(--graph-point-halo)" /><circle cx={p.screen.x} cy={p.screen.y} r={p.id === anchor ? 11 : 8} fill={p.hex} stroke={p.id === anchor ? "var(--warning)" : "var(--graph-point-stroke)"} strokeWidth={p.id === anchor ? 5 : 2} />{(i % 3 === 0 || p.id === anchor) && <text className="point-label" x={p.screen.x + 12} y={p.screen.y + 4}>{p.name}</text>}</g>)}
  </svg>;
}
function App() {
  const [colors, setColors] = useState([]), [draft, setDraft] = useState([]), [source, setSource] = useState("None");
  const [modalOpen, setModalOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [mode, setMode] = useState("rgb"), [angles, setAngles] = useState(initialAngles), [zoom, setZoom] = useState(1);
  const [selectedGroups, setSelectedGroups] = useState(null), [selectedLayers, setSelectedLayers] = useState(["Generated", "Edited"]);
  const [anchor, setAnchor] = useState(null), [hover, setHover] = useState(null), [visualized, setVisualized] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false), [settingsTab, setSettingsTab] = useState("appearance"), [updatesOpen, setUpdatesOpen] = useState(false);
  const [appearance, setAppearance] = useState(() => { try { return JSON.parse(localStorage.getItem("palette.appearance.v2") || "{}"); } catch { return {}; } });
  const fileInput = useRef(null);
  const groups = [...new Set(colors.map(c => c.group))], layers = [...new Set([...colors.map(c => c.layer), "Generated", "Edited"])];
  const shown = colors.filter(c => (selectedGroups === null || selectedGroups.includes(c.group)) && selectedLayers.includes(c.layer));
  const currentAnchor = shown.find(c => c.id === anchor);
  const ranked = currentAnchor ? shown.filter(c => c.id !== anchor).map(c => ({ ...c, d: distance(position(currentAnchor, mode), position(c, mode)) })).sort((a, b) => a.d - b.d) : [];
  const openModal = () => { setDraft(colors.map(c => ({ ...c }))); setError(""); setModalOpen(true); };
  const closeModal = () => { setModalOpen(false); };
  const handleFile = async file => { if (!file) return; setBusy(true); setError(""); try { const rows = await extractFile(file); if (!rows.length) throw new Error("No hex or RGB colors were found in this file."); setDraft(rows.map(c => ({ ...c, id: uid() }))); setSource(file.name); } catch (err) { setError(err.message); } finally { setBusy(false); if (fileInput.current) fileInput.current.value = ""; } };
  const updateDraft = (id, patch) => setDraft(rows => rows.map(c => c.id === id ? { ...c, ...patch } : c));
  const applyDraft = () => { const invalid = draft.find(c => !normalizeHex(c.hex)); if (invalid) { setError(`Invalid hex value for ${invalid.name || "a color"}.`); return; } const next = draft.map(c => ({ ...c, hex: normalizeHex(c.hex), name: c.name.trim() || "Unnamed color", group: c.group.trim() || "Manual Palette" })); setColors(next); setSelectedGroups(null); setAnchor(null); setVisualized(true); closeModal(); };
  const setAngle = (axis, value) => setAngles(current => ({ ...current, [axis]: Math.max(axis === "x" ? -83 : -180, Math.min(axis === "x" ? 83 : 180, Number(value) || 0)) }));
  const setLook = (key, value) => { const next = { ...appearance, [key]: value }; setAppearance(next); localStorage.setItem("palette.appearance.v2", JSON.stringify(next)); if (value) document.documentElement.setAttribute(key, value); else document.documentElement.removeAttribute(key); };
  const resetLook = () => { localStorage.removeItem("palette.appearance.v2"); setAppearance({}); document.documentElement.setAttribute("data-theme", "light"); document.documentElement.setAttribute("data-temperature", "cherry"); ["data-contrast", "data-screen", "data-text-scale"].forEach(k => document.documentElement.removeAttribute(k)); };
  React.useEffect(() => { Object.entries(appearance).forEach(([key, value]) => value && document.documentElement.setAttribute(key, value)); }, []);
  return <div className="app">
    <Header
      title="Palette Visualizer"
      links={[
        { label: "BA Design System ↗", href: "https://shubhamarya-uxnai.github.io/BA-Design-Sytem/", external: true },
        { label: "Updates", onClick: () => setUpdatesOpen(true) },
        { label: "GitHub ↗", href: "https://github.com/shubhamarya-uxnai/Color-Palette-Visualizer", external: true },
        { label: "Portfolio ↗", href: "https://bunnyarya.framer.website/", external: true },
      ]}
      theme={appearance["data-theme"] || "light"}
      onThemeToggle={() => setLook("data-theme", (appearance["data-theme"] || "light") === "dark" ? "light" : "dark")}
    />
    <div className="shell"><aside className="left" data-ba-component="Sidebar"><div className="sidebar-upload"><ActionButton variant="primary" onClick={openModal}>Upload / Edit</ActionButton></div><Group title="Color Space"><div className="segmented" role="group" aria-label="Color space">{["rgb", "hsl", "hct"].map(m => <ActionButton key={m} variant={mode === m ? "primary" : "ghost"} size="small" aria-pressed={mode === m} onClick={() => setMode(m)}>{m.toUpperCase()}</ActionButton>)}</div><p className="hint">Switch between RGB, HSL, and true HCT coordinates.</p></Group>
      <Group title="Groups">{groups.length ? groups.map(g => <label key={g} className="check"><input type="checkbox" checked={selectedGroups === null || selectedGroups.includes(g)} onChange={e => setSelectedGroups(current => { const set = new Set(current ?? groups); e.target.checked ? set.add(g) : set.delete(g); return [...set]; })} />{g}</label>) : <p className="hint">Upload a PDF or CSV to create groups.</p>}</Group>
      <Group title="Layers">{layers.map(l => <label key={l} className="check"><input type="checkbox" checked={selectedLayers.includes(l)} onChange={e => setSelectedLayers(current => e.target.checked ? [...current, l] : current.filter(x => x !== l))} />{l}</label>)}</Group>
      <Group title="View Angles"><div className="control-grid">{[["x", "X tilt", -83, 83], ["y", "Y turn", -180, 180], ["z", "Z roll", -180, 180]].map(([axis, label, min, max]) => <label key={axis} className="num-row"><span>{label}</span><input type="range" min={min} max={max} value={angles[axis]} onChange={e => setAngle(axis, e.target.value)} /><input type="number" min={min} max={max} value={Math.round(angles[axis])} onChange={e => setAngle(axis, e.target.value)} aria-label={label} /></label>)}<div className="btnrow">{[["Front", { x: 0, y: 0, z: 0 }], ["Top", { x: -77, y: 0, z: 0 }], ["Side", { x: 0, y: 77, z: 0 }]].map(([label, value]) => <ActionButton key={label} onClick={() => setAngles(value)}>{label}</ActionButton>)}</div></div></Group>
      <Group title="Visible Colors"><div className="palette-list">{shown.map(c => <button key={c.id} className="swatch-row" onClick={() => setAnchor(c.id)}><span className="swatch" style={{ background: c.hex }} /><span>{c.group} · {c.name}<br /><span className="hint">{c.layer}</span></span><code>{c.hex}</code></button>)}</div></Group></aside>
      <main className="stage"><div className="stage-head"><div><h2>{modeInfo[mode][0]}</h2><p>{modeInfo[mode][1]}</p></div><ActionButton variant="primary" size="small" disabled={!colors.length} onClick={() => setVisualized(true)}>Visualise these colors</ActionButton></div><div className="stage-wrap"><Plot colors={shown} mode={mode} angles={angles} setAngles={setAngles} zoom={zoom} setZoom={setZoom} anchor={anchor} setAnchor={setAnchor} setHover={setHover} active={visualized} />{!colors.length && <div className="empty"><div className="empty-card" data-ba-component="Surface"><div className="mark" /><h2>No color palette in the system</h2><p>Start with a PDF or CSV. Colors are extracted locally in your browser and can be edited before plotting.</p><div className="btnrow"><ActionButton variant="primary" size="large" onClick={openModal}>Upload PDF or CSV</ActionButton></div></div></div>}<div className="legend">{groups.map(g => <span key={g} className="pill"><span className="dot" style={{ background: groupColor(g, colors) }} />{g}</span>)}</div></div></main>
      <aside className="right" data-ba-component="Sidebar"><Group title="Selection"><strong>{hover ? `${hover.group} · ${hover.name} · ${hover.hex}` : "Hover a color point"}</strong><p className="hint">{hover ? `${hover.layer}. ${hover.coord.label}. ${metadata(hover.hex).rgb} · ${metadata(hover.hex).hsl} · ${metadata(hover.hex).hct}` : "Color metadata will appear here after a palette is visualized."}</p></Group><Group title="Palette Stats"><div className="metric"><span>Colors</span><b>{colors.length}</b></div><div className="metric"><span>Groups</span><b>{groups.length}</b></div><div className="metric"><span>Source</span><b>{source}</b></div></Group><Group title="Distance Plan"><p className="hint">{currentAnchor ? `Distances from ${currentAnchor.name} in ${mode.toUpperCase()} coordinates.` : "Click a color point to pin it and compare visible distances."}</p><div className="palette-list">{ranked.slice(0, 6).map(c => <div key={c.id} className="swatch-row"><span className="swatch" style={{ background: c.hex }} /><span>{c.name}</span><code>{c.d.toFixed(3)}</code></div>)}</div></Group></aside></div>
    <Dialog isOpen={modalOpen} onOpenChange={setModalOpen} aria-label="Upload and edit palette" className="modal"><div className="modal-head"><div><h2>Upload and edit palette</h2><p>CSV and PDF values are extracted in your browser.</p></div><div className="spacer" /><div className="modal-top-actions"><ActionButton onClick={() => fileInput.current?.click()}>Upload file</ActionButton><ActionButton onClick={() => setDraft(rows => [...rows, { id: uid(), group: "Manual Palette", name: `Color ${rows.length + 1}`, hex: "#7D8CFF", layer: "Edited" }])}>Add color</ActionButton><ActionButton variant="primary" disabled={!draft.length || busy} onClick={applyDraft}>Visualise</ActionButton><IconAction icon="close" aria-label="Close" onClick={closeModal} /></div></div><div className="modal-body"><label className={`drop ${draft.length ? "compact" : ""}`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); }}><input ref={fileInput} type="file" accept=".csv,.pdf,text/csv,application/pdf" onChange={e => handleFile(e.target.files[0])} /><span className="drop-mark material-symbols-rounded">upload</span><span><strong>Upload PDF or CSV</strong><span className="hint">Drop a file here or click to choose.</span></span></label>{busy && <div className="loading on"><Loader Type="Circular" />Extracting colors…</div>}{error && <p className="error" role="alert">{error}</p>}<div className="editor">{!draft.length && <p className="hint">No editable colors yet. Upload a file or add a color manually.</p>}{draft.map(c => <div className="color-edit" key={c.id}><span className="swatch" style={{ background: normalizeHex(c.hex) || "transparent" }} /><input aria-label="Color name" value={c.name} onChange={e => updateDraft(c.id, { name: e.target.value, layer: "Edited" })} /><input aria-label="Hex" value={c.hex} onChange={e => updateDraft(c.id, { hex: e.target.value, layer: "Edited" })} /><input aria-label="Group" value={c.group} onChange={e => updateDraft(c.id, { group: e.target.value, layer: "Edited" })} /><input aria-label="RGB" value={normalizeHex(c.hex) ? metadata(c.hex).rgb : "Invalid hex"} readOnly /><input aria-label="HCT" value={normalizeHex(c.hex) ? metadata(c.hex).hct : "Invalid hex"} readOnly /><IconAction icon="close" aria-label={`Remove ${c.name}`} onClick={() => setDraft(rows => rows.filter(x => x.id !== c.id))} /></div>)}</div></div></Dialog>
    <Dialog isOpen={settingsOpen} onOpenChange={setSettingsOpen} aria-label="Settings" className="apprdlg"><div className="apprhead"><div className="tabs" role="tablist"><ActionButton variant={settingsTab === "appearance" ? "primary" : "ghost"} size="small" role="tab" aria-selected={settingsTab === "appearance"} onClick={() => setSettingsTab("appearance")}>Appearance</ActionButton><ActionButton variant={settingsTab === "updates" ? "primary" : "ghost"} size="small" role="tab" aria-selected={settingsTab === "updates"} onClick={() => setSettingsTab("updates")}>Updates</ActionButton></div><IconAction icon="close" aria-label="Close settings" onClick={() => setSettingsOpen(false)} /></div><div className="apprbody">{settingsTab === "appearance" ? <>{[["data-theme", "Theme", [["light", "Light"], ["dark", "Dark"]]], ["data-contrast", "Contrast", [["", "Default"], ["high", "High"]]], ["data-temperature", "Temperature", [["cherry", "Cherry"], ["warm", "Warm"], ["cool", "Cool"]]], ["data-screen", "Screen size", [["", "Auto"], ["desktop", "Desktop"], ["tablet", "Tablet"], ["mobile", "Mobile"]]], ["data-text-scale", "Text size", [["1", "1x"], ["1.2x", "1.2x"], ["1.4x", "1.4x"]]]].map(([key, label, choices]) => <Select key={key} label={label} value={appearance[key] ?? choices[0][0]} options={choices.map(([value, text]) => ({ value, label: text }))} onChange={value => setLook(key, value)} />)}<div className="appr-actions"><ActionButton variant="ghost" size="small" onClick={resetLook}>Reset to default</ActionButton></div></> : <div className="updates-pane"><h2>What’s new</h2><p>v1.4.0 · Adopted shared BA Header, Cherry + Leaf Green mode, and Updates changelog.</p><p><a href="https://github.com/shubhamarya-uxnai/Color-Palette-Visualizer/releases/tag/v1.4.0" target="_blank" rel="noreferrer">View v1.4.0 release notes</a></p></div>}</div></Dialog>
    <UpdatesDialog
      isOpen={updatesOpen}
      onOpenChange={setUpdatesOpen}
      projectName="Palette Visualizer"
      repoUrl="https://github.com/shubhamarya-uxnai/Color-Palette-Visualizer"
      releases={[
        { version: "v1.4.0", title: "React Aria, Cherry & Shared Header", notes: "Migrated modals and selects to React Aria BA components; adopted Cherry + Leaf Green default mode and shared Header." },
        { version: "v1.3.0", title: "React Aria Migration", notes: "Migrated modals, selects, and controls to React Aria BA components." },
        { version: "v1.2.1", title: "Theme-Aware 3D Graph", notes: "Theme-aware 3D graph guides, HSL/HCT cylinder wireframes, axis labels, and contrast fixes." },
        { version: "v1.2.0", title: "Progress & Stepper Inheritance", notes: "Inherited BA Progress Indicator, Loaders, and Stepper components." },
        { version: "v1.1.0", title: "React & True HCT Rebuild", notes: "Rebuilt Palette Visualizer in React with BA adapter and true HCT coordinates." },
        { version: "ba-ds-v0.1.0", title: "Shared BA Design System v0.1.0", notes: "Inherited shared BA Design System tokens and typography." },
        { version: "v1.0.0", title: "Initial Release", notes: "Browser-based PDF/CSV palette extraction and 3D plotting." },
      ]}
    />
  </div>;
}
createRoot(document.getElementById("root")).render(<App />);
