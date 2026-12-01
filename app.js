const MEMBERS = {
  hears: { id: "hears", name: "Hears", zone: "Personal · Head", role: "Member of the head. A message that enters here is heard, and can be passed to the heart." },
  heart: { id: "heart", name: "Heart", zone: "Mystical · Body", role: "Member of the body. It outputs a message that entered here, or one the hears passed on." },
  body: { id: "body", name: "Body", zone: "Mystical", role: "The body’s output is a message that entered here, or one the heart passed down." },
  colon: { id: "colon", name: "Colon", zone: "Mystical · Body", role: "Lower member. Messages in this test pass above it and are not output here." },
};

const INDIRECT = {
  "hears-heart": { root: "hears", reach: "heart" },
  "hears-body": { root: "hears", reach: "body" },
  "heart-body": { root: "heart", reach: "body" },
};

const SEGMENTS = {
  "in-hears": {
    to: "hears",
    paths: ["p-in-hears"],
    curves: [[[656, 118], [570, 108], [500, 140], [448, 176]]],
  },
  "in-heart": {
    to: "heart",
    paths: ["p-in-heart"],
    curves: [[[656, 250], [620, 250], [560, 360], [486, 374]]],
  },
  "in-body": {
    to: "body",
    paths: ["p-in-body"],
    curves: [[[656, 430], [590, 470], [480, 510], [370, 530]]],
  },
  "to-heart": {
    to: "heart",
    paths: ["p-arc-hh"],
    curves: [[[448, 176], [470, 250], [460, 330], [486, 374]]],
  },
  "to-body": {
    to: "body",
    paths: ["p-arc-hb"],
    curves: [[[486, 374], [450, 450], [410, 500], [370, 530]]],
  },
};

const DEFAULT_NOTE = "Rises when a message reaches the heart or the body.";
const WAVE_GATES = [8, 36, 72];

const state = {
  selected: "hears",
  zone: "all",
  fulness: 0,
  note: DEFAULT_NOTE,
  latest: { hears: null, heart: null, body: null },
  fresh: [],
  queue: [],
  runs: [],
};

let busy = false;
let seq = 0;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function announce(msg) {
  const el = document.getElementById("live");
  el.textContent = "";
  setTimeout(() => { el.textContent = msg; }, 20);
}

function applyLock() {
  document.body.classList.toggle("is-busy", busy);
  document.querySelectorAll("button").forEach((b) => { b.disabled = busy; });
}

async function withLock(fn) {
  if (busy) return;
  busy = true;
  applyLock();
  try { await fn(); }
  finally {
    busy = false;
    document.getElementById("figure").classList.remove("is-running");
    applyLock();
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cubic(p0, p1, p2, p3, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

function flatten(curves) {
  const pts = [];
  curves.forEach((c, i) => {
    const samples = cubic(c[0], c[1], c[2], c[3], 22);
    if (i) samples.shift();
    pts.push(...samples);
  });
  return pts;
}

function plan(root, reach) {
  if (root === "hears" && reach === "heart") return ["in-hears", "to-heart"];
  if (root === "hears" && reach === "body") return ["in-hears", "to-heart", "to-body"];
  if (root === "heart" && reach === "body") return ["in-heart", "to-body"];
  if (root === "heart") return ["in-heart"];
  if (root === "body") return ["in-body"];
  return ["in-hears"];
}

function hopsOf(ids) {
  return ids.map((id) => SEGMENTS[id].to);
}

function pathLabel(ids) {
  return hopsOf(ids).map((id) => MEMBERS[id].name).join(" → ");
}

function modeOf() {
  return document.querySelector('input[name="mode"]:checked').value;
}

function choice() {
  if (modeOf() === "indirect") {
    const route = INDIRECT[document.getElementById("indirect-route").value];
    return { mode: "indirect", root: route.root, reach: route.reach };
  }
  return { mode: "direct", root: document.getElementById("root").value, reach: "stop" };
}

function describe(item) {
  const ids = plan(item.root, item.reach);
  const names = hopsOf(ids);
  const rootName = MEMBERS[item.root].name;
  if (item.mode === "direct") {
    return `Direct. The message enters at the ${rootName.toLowerCase()} on its own input. Output: the message, root ${rootName}.`;
  }
  const later = names.slice(1).map((id) => MEMBERS[id].name.toLowerCase()).join(" and the ");
  return `Indirect. Root ${rootName}. It enters at the ${MEMBERS[names[0]].name.toLowerCase()}, then is passed to the ${later}. Those later outputs are indirect. The root stays ${rootName}.`;
}

function outputLine(member, text, root, from) {
  const q = `“${text}”`;
  const rootName = MEMBERS[root].name;
  if (!from) return `Direct output of the ${MEMBERS[member].name.toLowerCase()}: ${q}. Root: ${rootName}.`;
  return `Indirect output of the ${MEMBERS[member].name.toLowerCase()}: ${q}. Root: ${rootName}. From the ${MEMBERS[from].name.toLowerCase()}.`;
}

function linesFromBox() {
  return document.getElementById("payload").value
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);
}

function formItems() {
  const texts = linesFromBox();
  const picked = choice();
  return texts.map((text) => ({ text: text.slice(0, 120), ...picked }));
}

function placeToken(x, y, text) {
  const token = document.getElementById("token");
  const label = document.getElementById("token-text");
  const bg = document.getElementById("token-bg");
  const shown = text.length > 18 ? text.slice(0, 17) + "…" : text;
  label.textContent = shown;
  const w = Math.max(48, shown.length * 6.4 + 18);
  bg.setAttribute("width", w);
  bg.setAttribute("x", -w / 2);
  token.setAttribute("transform", `translate(${x} ${y})`);
  token.classList.add("on");
}

function hideToken() {
  document.getElementById("token").classList.remove("on");
}

function animate(points, text) {
  return new Promise((resolve) => {
    if (!points.length) { resolve(); return; }
    const bead = document.getElementById("bead");
    const segs = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const len = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      segs.push({ a: points[i - 1], b: points[i], len });
      total += len;
    }
    const t0 = performance.now();
    function frame(now) {
      const t = Math.min(1, (now - t0) / 780);
      const e = 1 - Math.pow(1 - t, 3);
      let dist = e * total;
      let x = points[0][0];
      let y = points[0][1];
      for (const s of segs) {
        if (dist <= s.len || s === segs[segs.length - 1]) {
          const u = s.len === 0 ? 0 : Math.min(1, dist / s.len);
          x = s.a[0] + (s.b[0] - s.a[0]) * u;
          y = s.a[1] + (s.b[1] - s.a[1]) * u;
          break;
        }
        dist -= s.len;
      }
      bead.setAttribute("cx", x);
      bead.setAttribute("cy", y);
      bead.classList.add("on");
      placeToken(x, y, text);
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    placeToken(points[0][0], points[0][1], text);
    requestAnimationFrame(frame);
  });
}

function light(seg, bodyToo) {
  document.getElementById("figure").classList.add("is-running");
  document.querySelectorAll(".route").forEach((p) => p.classList.remove("live"));
  seg.paths.forEach((id) => document.getElementById(id)?.classList.add("live"));
  document.getElementById("spine").classList.toggle("live", bodyToo || seg.to === "body");
  document.querySelector(`[data-ring="${seg.to}"]`)?.classList.add("hot");
}

async function runItem(item) {
  const ids = plan(item.root, item.reach);
  const outputs = [];
  document.querySelectorAll(".ring").forEach((r) => r.classList.remove("hot"));
  for (let i = 0; i < ids.length; i++) {
    const seg = SEGMENTS[ids[i]];
    const from = i === 0 ? null : SEGMENTS[ids[i - 1]].to;
    light(seg, ids.some((id) => SEGMENTS[id].to === "body"));
    const points = flatten(seg.curves);
    if (reduced) {
      const last = points[points.length - 1];
      document.getElementById("bead").setAttribute("cx", last[0]);
      document.getElementById("bead").setAttribute("cy", last[1]);
      document.getElementById("bead").classList.add("on");
      placeToken(last[0], last[1], item.text);
    } else {
      await Promise.race([
        animate(points, item.text),
        wait(1100),
      ]);
    }
    const out = {
      member: seg.to,
      text: item.text,
      root: item.root,
      from,
      kind: from ? "indirect" : "direct",
      line: outputLine(seg.to, item.text, item.root, from),
    };
    outputs.push(out);
    state.latest[seg.to] = out;
    state.fresh = [seg.to];
    if (seg.to === "heart") state.fulness = Math.min(100, state.fulness + 12);
    if (seg.to === "body") state.fulness = Math.min(100, state.fulness + 18);
    const touched = hopsOf(ids.slice(0, i + 1));
    state.note = seg.to === "hears" && touched.length === 1
      ? "Unchanged. This message stopped at the hears."
      : `The message is at the ${MEMBERS[seg.to].name.toLowerCase()}. Root: ${MEMBERS[item.root].name}.`;
    if (seg.to === "body") document.getElementById("spine").classList.add("flash");
    else document.getElementById("arrow-" + seg.to)?.classList.add("flash");
    render();
    if (i < ids.length - 1) await wait(reduced ? 0 : 320);
  }
  state.runs.unshift({
    id: ++seq,
    text: item.text,
    mode: item.mode,
    root: item.root,
    path: pathLabel(ids),
    outputs,
  });
  if (state.runs.length > 12) state.runs.pop();
  state.note = `“${item.text}” · root ${MEMBERS[item.root].name} · ${pathLabel(ids)}.`;
  render();
  announce(`${pathLabel(ids)}. Root ${MEMBERS[item.root].name}.`);
}

function itemKind(item) {
  return item.mode === "indirect" ? "Indirect" : "Direct";
}

function syncFlow() {
  const indirect = modeOf() === "indirect";
  document.getElementById("direct-field").hidden = indirect;
  document.getElementById("indirect-field").hidden = !indirect;
  document.getElementById("route-reading").textContent = describe(choice());
}

function renderQueue() {
  const root = document.getElementById("queue");
  if (!state.queue.length) {
    root.innerHTML = "";
    return;
  }
  root.innerHTML = state.queue.map((item, i) => `
    <li>
      <span><b>${esc(item.text)}</b> · ${esc(itemKind(item))} · ${esc(pathLabel(plan(item.root, item.reach)))}</span>
      <button type="button" data-drop="${i}" aria-label="Remove">Remove</button>
    </li>
  `).join("");
}

function renderOutputs() {
  ["hears", "heart", "body"].forEach((id) => {
    const last = state.latest[id];
    const kindEl = document.getElementById("kind-" + id);
    const slot = document.getElementById("slot-" + id);
    const chip = document.querySelector(`.chip[data-for="${id}"]`);
    chip.classList.toggle("is-selected", state.selected === id);
    chip.classList.toggle("fresh", state.fresh.includes(id));
    if (!last) {
      kindEl.className = "kind";
      kindEl.textContent = "—";
      slot.textContent = "No output yet.";
      return;
    }
    const rootName = MEMBERS[last.root].name;
    kindEl.className = "kind " + last.kind;
    kindEl.textContent = last.from
      ? `Indirect · from ${MEMBERS[last.from].name} · root ${rootName}`
      : `Direct · root ${rootName}`;
    slot.textContent = `“${last.text}”`;
  });
}

function renderResults() {
  const root = document.getElementById("results");
  if (!state.runs.length) {
    root.innerHTML = '<li class="empty">No output yet. Send one message, or a list of them.</li>';
    return;
  }
  root.innerHTML = state.runs.map((run) => `
    <li>
      <header>
        <b>“${esc(run.text)}”</b>
        <span>${esc(itemKind(run))} · root ${esc(MEMBERS[run.root].name)} · ${esc(run.path)}</span>
      </header>
      ${run.outputs.map((o) => `
        <div class="hop">
          <span>${esc(MEMBERS[o.member].name)} · ${o.from ? "indirect · from " + esc(MEMBERS[o.from].name) : "direct"}</span>
          <b>“${esc(o.text)}”</b>
        </div>
      `).join("")}
    </li>
  `).join("");
}

function renderFulness() {
  document.getElementById("meter-fill").style.width = state.fulness + "%";
  document.getElementById("meter").setAttribute("aria-valuenow", String(state.fulness));
  document.getElementById("fulness-side").textContent = String(state.fulness);
  document.getElementById("fulness-value").textContent = "Fulness " + state.fulness;
  document.getElementById("fulness-note").textContent = state.note;
  document.querySelectorAll(".wave").forEach((wave, i) => {
    wave.classList.toggle("filled", state.fulness >= WAVE_GATES[i]);
  });
}

function renderInspector() {
  const m = MEMBERS[state.selected];
  const last = state.latest[m.id];
  document.getElementById("inspector").innerHTML = `
    <p class="zone-name">${esc(m.zone)}</p>
    <h3>${esc(m.name)}</h3>
    <p>${esc(m.role)}</p>
    <p>${last ? esc(last.line) : "No output yet."}</p>
  `;
}

function renderSelection() {
  document.querySelectorAll("[data-pick]").forEach((btn) => {
    btn.setAttribute("aria-selected", btn.dataset.pick === state.selected ? "true" : "false");
  });
  document.querySelectorAll(".ring").forEach((ring) => {
    ring.classList.toggle("on", ring.dataset.ring === state.selected);
  });
}

function renderZone() {
  document.querySelectorAll("[data-zone-btn]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.dataset.zoneBtn === state.zone ? "true" : "false");
  });
  document.querySelectorAll("#figure [data-zone]").forEach((el) => {
    const zones = el.dataset.zone.split(/\s+/);
    el.classList.toggle("dim", state.zone !== "all" && !zones.includes(state.zone));
  });
}

function render() {
  renderOutputs();
  renderResults();
  renderFulness();
  renderInspector();
  renderSelection();
  renderZone();
  renderQueue();
  applyLock();
}

async function sendItems(items) {
  if (!items.length) return;
  await withLock(async () => {
    for (const item of items) await runItem(item);
    hideToken();
  });
}

function clearResults() {
  state.fulness = 0;
  state.note = DEFAULT_NOTE;
  state.latest = { hears: null, heart: null, body: null };
  state.fresh = [];
  state.runs = [];
  document.querySelectorAll(".route").forEach((el) => el.classList.remove("live"));
  document.getElementById("spine").classList.remove("live", "flash");
  document.querySelectorAll(".arrow").forEach((el) => el.classList.remove("flash"));
  document.querySelectorAll(".ring").forEach((el) => el.classList.remove("hot"));
  document.getElementById("bead").classList.remove("on");
  hideToken();
  render();
}

function bind() {
  document.querySelectorAll('input[name="mode"]').forEach((input) => {
    input.addEventListener("change", syncFlow);
  });
  document.getElementById("root").addEventListener("change", syncFlow);
  document.getElementById("indirect-route").addEventListener("change", syncFlow);
  document.getElementById("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const queued = state.queue.splice(0);
    const items = queued.length ? queued : formItems();
    renderQueue();
    sendItems(items);
  });
  document.getElementById("add").addEventListener("click", () => {
    const items = formItems();
    if (!items.length) return;
    state.queue.push(...items);
    document.getElementById("payload").value = "";
    renderQueue();
  });
  document.getElementById("queue").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-drop]");
    if (!btn || busy) return;
    state.queue.splice(Number(btn.dataset.drop), 1);
    renderQueue();
  });
  document.getElementById("sample").addEventListener("click", () => {
    const text = linesFromBox()[0] || "signal";
    state.queue = [
      { text, mode: "direct", root: "hears", reach: "stop" },
      { text, mode: "indirect", root: "hears", reach: "heart" },
      { text, mode: "indirect", root: "heart", reach: "body" },
      { text, mode: "direct", root: "body", reach: "stop" },
    ];
    renderQueue();
  });
  document.getElementById("clear").addEventListener("click", clearResults);
  document.getElementById("zonebar").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-zone-btn]");
    if (!btn || busy) return;
    state.zone = btn.dataset.zoneBtn;
    renderZone();
  });
  document.getElementById("members").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick]");
    if (!btn) return;
    state.selected = btn.dataset.pick;
    render();
  });
  document.getElementById("figure").addEventListener("click", (e) => {
    const hit = e.target.closest("[data-member]");
    if (!hit) return;
    state.selected = hit.dataset.member;
    render();
  });
  document.getElementById("outputs").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-for]");
    if (!chip) return;
    state.selected = chip.dataset.for;
    render();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bind();
  syncFlow();
  render();
});
