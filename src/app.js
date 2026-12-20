import { inspectManifest, parseManifest, CATEGORIES } from "./inspector.js";
import { EXAMPLES } from "./examples.js";

const $ = (id) => document.getElementById(id);
const input = $("manifestInput");
let report = null;
let filter = "all";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function render(r) {
  report = r;
  $("scoreNum").textContent = r.score;
  const ring = $("ringFg");
  ring.style.strokeDashoffset = String(377 * (1 - r.score / 100));
  ring.style.stroke = r.score >= 80 ? "var(--teal)" : r.score >= 60 ? "var(--amber)" : "var(--red)";
  const badge = $("gradeBadge");
  badge.textContent = r.grade;
  badge.className = "grade-badge g-" + r.grade.toLowerCase();
  $("agentName").textContent = r.name;
  $("agentDid").textContent = r.did || "no DID declared";
  $("verdict").textContent = r.verdict + (r.capped ? ` (raw ${r.rawScore}, capped)` : "");
  const rf = $("redFlags");
  rf.hidden = !r.redFlags.length;
  rf.innerHTML = r.redFlags.map((f) =>
    `<div class="red-flag"><strong>Red flag: ${esc(f.label)}</strong><p>${esc(f.detail)}</p></div>`).join("");
  $("countRow").innerHTML =
    `<span class="chip pass">${r.counts.pass} passing</span>` +
    `<span class="chip warn">${r.counts.warn} partial</span>` +
    `<span class="chip fail">${r.counts.fail} failing</span>` +
    `<span class="chip">${r.counts.total} checks</span>`;
  $("catSummary").textContent = `${r.score}/100 · grade ${r.grade}`;
  $("categories").innerHTML = r.categories.map((c) => `
    <div class="cat-row">
      <span class="cat-label">${esc(c.label)}</span>
      <span class="cat-score">${c.earned} / ${c.max} · ${c.passed}/${c.total} checks</span>
      <span class="bar"><i class="${c.pct < 50 ? "low" : c.pct < 80 ? "mid" : ""}" style="width:${c.pct}%"></i></span>
    </div>`).join("");
  renderChecks();
  $("fixList").innerHTML = r.fixes.map((f) => `
    <li class="fix">
      <span class="prio ${f.priority}">${f.priority}</span>
      <div><strong>${esc(f.label)}</strong><p>${esc(f.fix)}</p></div>
      <span class="gain">+${f.lost} pts</span>
    </li>`).join("");
  $("noFixes").hidden = r.fixes.length > 0;
}

function renderChecks() {
  if (!report) return;
  $("checks").innerHTML = CATEGORIES.map((cat) => {
    const mine = report.checks.filter((c) => c.category === cat.id &&
      (filter === "all" || c.status === filter));
    if (!mine.length) return "";
    return `<div class="check-group"><h3>${esc(cat.label)}</h3>` + mine.map((c) => `
      <div class="check">
        <span class="status ${c.status}">${c.status.toUpperCase()}</span>
        <div><strong>${esc(c.label)}</strong><p>${esc(c.evidence)}</p></div>
        <span class="pts">${c.earned} / ${c.max}</span>
      </div>`).join("") + "</div>";
  }).join("") || `<p class="dim">No checks match this filter.</p>`;
}

function inspectFromInput() {
  const parsed = parseManifest(input.value);
  const err = $("inputError");
  if (!parsed.ok) {
    err.textContent = parsed.error;
    err.hidden = false;
    return false;
  }
  err.hidden = true;
  render(inspectManifest(parsed.manifest));
  return true;
}

function loadDemo(key) {
  const demo = EXAMPLES[key];
  if (!demo) return;
  input.value = JSON.stringify(demo.manifest, null, 2);
  document.querySelectorAll(".demo-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.demo === key));
  inspectFromInput();
}

document.querySelectorAll(".demo-btn").forEach((b) =>
  b.addEventListener("click", () => loadDemo(b.dataset.demo)));
document.querySelectorAll(".filter-btn").forEach((b) =>
  b.addEventListener("click", () => {
    filter = b.dataset.filter;
    document.querySelectorAll(".filter-btn").forEach((x) =>
      x.classList.toggle("active", x === b));
    renderChecks();
  }));
$("inspectBtn").addEventListener("click", inspectFromInput);
input.addEventListener("input", () => {
  document.querySelectorAll(".demo-btn").forEach((b) => b.classList.remove("active"));
});
$("formatBtn").addEventListener("click", () => {
  const parsed = parseManifest(input.value);
  if (parsed.ok) input.value = JSON.stringify(parsed.manifest, null, 2);
  inspectFromInput();
});
$("fileInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  input.value = await file.text();
  inspectFromInput();
});
$("copyBtn").addEventListener("click", async () => {
  if (!report) return;
  const lines = [
    `Agent Trust Inspector — ${report.name}`,
    `Score ${report.score}/100 · Grade ${report.grade} · ${report.did || "no DID"}`,
    report.verdict, "",
    ...report.redFlags.map((f) => `RED FLAG: ${f.label} — ${f.detail}`),
    ...(report.redFlags.length ? [""] : []),
    ...report.categories.map((c) => `${c.label}: ${c.earned}/${c.max}`), "",
    "Fixes (priority order):",
    ...(report.fixes.length
      ? report.fixes.map((f) => `[${f.priority}] ${f.label} (+${f.lost}) — ${f.fix}`)
      : ["None."]), "",
    report.note,
  ];
  await navigator.clipboard.writeText(lines.join("\n"));
  $("copyBtn").textContent = "Copied";
  setTimeout(() => { $("copyBtn").textContent = "Copy report"; }, 1600);
});
$("downloadBtn").addEventListener("click", () => {
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "agent-trust-report.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

// Deep links for demos/screenshots: ?demo=safe|mid|risky&view=evidence|fixes|how
const params = new URLSearchParams(location.search);
loadDemo(EXAMPLES[params.get("demo")] ? params.get("demo") : "safe");
const view = params.get("view");
if (view && document.getElementById(view)) {
  requestAnimationFrame(() =>
    document.getElementById(view).scrollIntoView({ block: "start", behavior: "instant" }));
}
