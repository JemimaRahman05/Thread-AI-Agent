const API_BASE = ["5173", "3000"].includes(window.location.port)
  ? "http://127.0.0.1:8000"
  : window.location.origin;

const state = {
  apiBase: API_BASE,
  token: localStorage.getItem("threadai_token") || null,
  user: null,
  allMotifs: [],
  chatHistory: [],
  craft: "",
  category: "",
  search: "",
  page: 1,
  authMode: "login",
  collections: JSON.parse(
    localStorage.getItem("threadai_collections") ||
      '[{"id":"default","name":"Eid 2026 Collection","items":[]}]'
  ),
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 3000);
}

async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers["Authorization"] = `Bearer ${state.token}`;
  if (options.body && !(options.body instanceof URLSearchParams)) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${state.apiBase}${path}`, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

/* ---------- Navigation ---------- */
function switchTab(tab) {
  document.querySelectorAll(".nav-tab").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === tab)
  );
  document.querySelectorAll(".tab-panel").forEach((p) =>
    p.classList.toggle("active", p.id === `tab-${tab}`)
  );
  if (tab === "motifs") loadMotifs();
  if (tab === "collections") renderCollections();
}

document.querySelectorAll(".nav-tab").forEach((btn) =>
  btn.addEventListener("click", () => switchTab(btn.dataset.tab))
);

/* ---------- Auth (JWT) ---------- */
async function loadCurrentUser() {
  if (!state.token) {
    state.user = null;
    renderAuth();
    return;
  }
  try {
    state.user = await apiFetch("/api/v1/auth/me");
  } catch {
    state.token = null;
    state.user = null;
    localStorage.removeItem("threadai_token");
  }
  renderAuth();
}

function renderAuth() {
  const area = $("authArea");
  const isAdmin = state.user?.role === "admin";
  $("openAddMotifBtn").classList.toggle("hidden", !isAdmin);
  $("reingestBtn").classList.toggle("hidden", !isAdmin);

  if (!state.user) {
    area.innerHTML = `<button class="btn btn-primary btn-sm" id="openAuthBtn">Sign In</button>`;
    $("openAuthBtn").addEventListener("click", () => openModal("authModal"));
  } else {
    area.innerHTML = `
      <div class="user-pill">
        <span>${escapeHtml(state.user.email)}</span>
        <span class="role-badge ${isAdmin ? "admin" : ""}">${state.user.role}</span>
        <button class="btn btn-ghost btn-sm" id="logoutBtn" style="padding:3px 8px">Logout</button>
      </div>
    `;
    $("logoutBtn").addEventListener("click", () => {
      state.token = null;
      state.user = null;
      localStorage.removeItem("threadai_token");
      renderAuth();
      showToast("Logged out");
    });
  }
}

document.querySelectorAll(".auth-tab").forEach((t) =>
  t.addEventListener("click", () => {
    state.authMode = t.dataset.mode;
    document.querySelectorAll(".auth-tab").forEach((b) =>
      b.classList.toggle("active", b === t)
    );
    $("authSubmitBtn").textContent =
      state.authMode === "login" ? "Sign In" : "Create Account";
    $("authError").classList.add("hidden");
  })
);

$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const errEl = $("authError");
  errEl.classList.add("hidden");

  try {
    if (state.authMode === "register") {
      await apiFetch("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      showToast("Account created! Signing you in...");
    }
    const form = new URLSearchParams({ username: email, password });
    const tokenData = await apiFetch("/api/v1/auth/login", {
      method: "POST",
      body: form,
    });
    state.token = tokenData.access_token;
    localStorage.setItem("threadai_token", state.token);
    await loadCurrentUser();
    closeModal("authModal");
    $("authForm").reset();
    showToast(`Welcome, ${email}`);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
});

/* ---------- AI Design Studio (Chat + Brief Builder + Visual Strip) ---------- */
const COLOR_HEX_MAP = [
  ["crimson", "#8b2635"],
  ["red", "#b3242b"],
  ["maroon", "#6b1d2f"],
  ["burgundy", "#6b1d2f"],
  ["antique gold", "#c59b27"],
  ["gold", "#d4af37"],
  ["emerald", "#1e4d3b"],
  ["forest green", "#1e4d3b"],
  ["sage green", "#7b937b"],
  ["green", "#2e6f40"],
  ["ivory", "#f6f0e4"],
  ["cream", "#f4ead5"],
  ["off-white", "#f5f1e8"],
  ["pearl white", "#f8f6f0"],
  ["white", "#ffffff"],
  ["indigo", "#263859"],
  ["peacock blue", "#0f5e78"],
  ["teal", "#1b6b6b"],
  ["mustard", "#d49b24"],
  ["ochre", "#cc8422"],
  ["terracotta", "#b85437"],
  ["rust", "#a84426"],
  ["magenta", "#a62467"],
  ["pink", "#d97b93"],
  ["peach", "#e8a088"],
  ["plum", "#5d2a42"],
  ["silver", "#c0c5ce"],
  ["champagne", "#ead8b8"],
  ["natural cane", "#c9a66b"],
  ["golden cane", "#cfa752"],
  ["black", "#23201e"],
  ["charcoal", "#3a3634"],
  ["earth brown", "#6e4730"],
];

async function ensureAllMotifsLoaded() {
  if (state.allMotifs.length) return state.allMotifs;
  try {
    const page = await apiFetch("/api/v1/motifs?page=1&page_size=50");
    state.allMotifs = page.items || [];
    $("statMotifs").textContent = page.total ?? state.allMotifs.length;
  } catch {
    state.allMotifs = [];
  }
  return state.allMotifs;
}

function findMatchingMotifs(replyText, toolCalls = []) {
  if (!state.allMotifs.length) return [];
  const lowerReply = (replyText || "").toLowerCase();
  const joinedTools = (toolCalls || []).join(" ").toLowerCase();
  const matched = [];
  const seen = new Set();

  const addMotif = (m) => {
    if (m && !seen.has(m.slug) && matched.length < 3) {
      seen.add(m.slug);
      matched.push(m);
    }
  };

  // 1. Exact slug mentioned in tool_calls (e.g. get_motif_details(slug='panna-hajar-jamdani'))
  for (const m of state.allMotifs) {
    if (joinedTools.includes(m.slug.toLowerCase())) addMotif(m);
  }

  // 2. Motif name or primary title (before parentheses) mentioned in reply
  for (const m of state.allMotifs) {
    const baseName = m.name.split("(")[0].trim().toLowerCase();
    if (lowerReply.includes(m.name.toLowerCase()) || (baseName.length >= 4 && lowerReply.includes(baseName))) {
      addMotif(m);
    }
  }

  // 3. Fallback: if search_motifs was called with craft_type and nothing matched by name
  if (!matched.length && joinedTools.includes("search_motifs")) {
    const craftMatch = joinedTools.match(/craft_type='([a-z_]+)'/);
    if (craftMatch) {
      state.allMotifs.filter((m) => m.craft_type === craftMatch[1]).slice(0, 2).forEach(addMotif);
    }
  }

  return matched;
}

function extractColorSwatches(replyText, matchedMotifs) {
  const lowerReply = (replyText || "").toLowerCase();
  const swatches = [];
  const seen = new Set();

  const addColor = (label) => {
    const clean = label.trim();
    const low = clean.toLowerCase();
    if (!clean || seen.has(low) || swatches.length >= 4) return;
    const hit = COLOR_HEX_MAP.find(([k]) => low.includes(k));
    if (hit) {
      seen.add(low);
      swatches.push({ name: clean, hex: hit[1] });
    }
  };

  for (const [key] of COLOR_HEX_MAP) {
    if (lowerReply.includes(key)) {
      const titleCase = key.replace(/\b\w/g, (c) => c.toUpperCase());
      addColor(titleCase);
    }
  }
  for (const m of matchedMotifs) {
    (m.recommended_colors || []).forEach(addColor);
  }
  return swatches;
}

function appendMessage(role, content, toolCalls = []) {
  const wrap = $("chatMessages");
  const div = document.createElement("div");
  div.className = `msg msg-${role}`;

  let toolsHtml = "";
  if (toolCalls && toolCalls.length) {
    toolsHtml = `<div class="tool-badges">${toolCalls
      .map((t) => `<span class="tool-pill">⚙ ${escapeHtml(t)}</span>`)
      .join("")}</div>`;
  }

  const matchedMotifs = role === "assistant" && toolCalls?.length ? findMatchingMotifs(content, toolCalls) : [];
  const swatches = matchedMotifs.length ? extractColorSwatches(content, matchedMotifs) : [];

  let visualHtml = "";
  let saveHtml = "";

  if (role === "assistant" && matchedMotifs.length) {
    const cardsHtml = matchedMotifs
      .map(
        (m) => `
      <div class="mini-motif-card" data-slug="${m.slug}">
        <img class="mini-motif-thumb" src="${m.image_url || ""}" alt="${escapeHtml(m.name)}" onerror="this.style.background='#efe5d8';this.removeAttribute('src')" />
        <div>
          <div class="mini-motif-title">${escapeHtml(m.name)}</div>
          <div class="mini-motif-meta">📍 ${escapeHtml(m.origin_region)} · ${escapeHtml(m.category)}</div>
          <span class="mini-motif-link">View Full Motif →</span>
        </div>
      </div>`
      )
      .join("");

    const swatchHtml = swatches
      .map(
        (s) => `<span class="swatch"><span class="swatch-dot" style="background:${s.hex}"></span>${escapeHtml(s.name)}</span>`
      )
      .join("");

    visualHtml = `
      <div class="visual-strip">
        <div class="strip-label">
          <span>✦ Visual Motif Inspiration &amp; Palette (Verified DB)</span>
          <span class="strip-count">${matchedMotifs.length} Matching Motif${matchedMotifs.length > 1 ? "s" : ""}</span>
        </div>
        <div class="strip-motif-row">${cardsHtml}</div>
        <div class="swatch-row">
          <div class="swatches">${swatchHtml}</div>
          <button class="btn btn-primary btn-sm save-concept-btn">★ Save Concept to Collection</button>
        </div>
      </div>`;
  } else if (role === "assistant" && content && !content.startsWith("Searching motifs") && !content.startsWith("Started a fresh") && !content.startsWith("Error:")) {
    saveHtml = `<div class="msg-actions"><button class="btn btn-ghost btn-sm save-concept-btn">★ Save to Collection</button></div>`;
  }

  div.innerHTML = `<div class="msg-bubble">${escapeHtml(content)}</div>${toolsHtml}${visualHtml}${saveHtml}`;

  div.querySelectorAll(".mini-motif-card").forEach((card) =>
    card.addEventListener("click", () => openMotifDetail(card.dataset.slug))
  );

  const saveBtn = div.querySelector(".save-concept-btn");
  if (saveBtn) {
    saveBtn.addEventListener("click", () => {
      saveToCollection({
        type: "design",
        title: matchedMotifs[0] ? `Design: ${matchedMotifs[0].name}` : "AI Design Concept",
        note: content.slice(0, 260) + (content.length > 260 ? "..." : ""),
      });
    });
  }

  wrap.appendChild(div);
  wrap.scrollTop = wrap.scrollHeight;
  return div;
}

async function sendChat(text) {
  const msg = text.trim();
  if (!msg) return;
  appendMessage("user", msg);
  $("chatInput").value = "";
  $("sendChatBtn").disabled = true;

  const loading = appendMessage("assistant", "Searching motifs & verified textile archives...");
  try {
    await ensureAllMotifsLoaded();
    const res = await apiFetch("/api/v1/chat", {
      method: "POST",
      body: JSON.stringify({ content: msg, history: state.chatHistory }),
    });
    loading.remove();
    appendMessage("assistant", res.reply, res.tool_calls || []);
    state.chatHistory.push({ role: "user", content: msg });
    state.chatHistory.push({ role: "assistant", content: res.reply });
    if (state.chatHistory.length > 16) state.chatHistory = state.chatHistory.slice(-16);
  } catch (err) {
    loading.remove();
    appendMessage("assistant", `Error: ${err.message}`);
  } finally {
    $("sendChatBtn").disabled = false;
  }
}

$("chatForm").addEventListener("submit", (e) => {
  e.preventDefault();
  sendChat($("chatInput").value);
});

$("briefForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const prompt = `Design recommendation request: Craft: ${$("bCraft").value}, Product: ${$("bProduct").value}, Occasion/Style: ${$("bOccasion").value}, Preferred Color: ${$("bColor").value}. Please respond in ${$("bLang").value}.`;
  sendChat(prompt);
});

document.querySelectorAll(".chip-btn").forEach((b) =>
  b.addEventListener("click", () => sendChat(b.dataset.prompt))
);

$("clearChatBtn").addEventListener("click", () => {
  state.chatHistory = [];
  $("chatMessages").innerHTML = `
    <div class="msg msg-assistant">
      <div class="msg-bubble">Started a fresh design session. Tell me your craft, product, occasion, or ask a heritage question!</div>
    </div>`;
});

/* ---------- Motif & Pattern Library ---------- */
async function loadMotifs() {
  const params = new URLSearchParams({ page: state.page, page_size: 9 });
  if (state.craft) params.set("craft_type", state.craft);
  if (state.category) params.set("category", state.category);
  if (state.search.length >= 2) params.set("q", state.search);

  const grid = $("motifGrid");
  grid.innerHTML = `<div class="empty-state">Loading traditional motifs...</div>`;
  try {
    const page = await apiFetch(`/api/v1/motifs?${params}`);
    if (!state.craft && !state.category && !state.search) {
      $("statMotifs").textContent = page.total;
    }
    if (!page.items.length) {
      grid.innerHTML = `<div class="empty-state">No motifs matched your filters.</div>`;
      $("motifPagination").innerHTML = "";
      return;
    }
    grid.innerHTML = page.items
      .map(
        (m) => `
      <article class="motif-card" data-slug="${m.slug}">
        <img class="motif-thumb" src="${m.image_url || ""}" alt="${escapeHtml(m.name)}" onerror="this.style.background='#efe5d8';this.removeAttribute('src')" />
        <div class="motif-body">
          <div class="motif-meta">
            <span class="tag">${m.craft_type.replace("_", " ")}</span>
            <span class="tag tag-cat">${m.category}</span>
          </div>
          <h3>${escapeHtml(m.name)}</h3>
          <div class="motif-origin">📍 ${escapeHtml(m.origin_region)}</div>
          <p class="motif-desc">${escapeHtml(m.description)}</p>
        </div>
      </article>`
      )
      .join("");

    grid.querySelectorAll(".motif-card").forEach((c) =>
      c.addEventListener("click", () => openMotifDetail(c.dataset.slug))
    );
    renderPagination(page);
  } catch (err) {
    grid.innerHTML = `<div class="empty-state">Could not connect to backend (${escapeHtml(err.message)}). Make sure FastAPI is running on ${escapeHtml(state.apiBase)}.</div>`;
  }
}

function renderPagination(page) {
  const el = $("motifPagination");
  if (page.pages <= 1) {
    el.innerHTML = "";
    return;
  }
  let html = "";
  for (let i = 1; i <= page.pages; i++) {
    html += `<button class="btn btn-sm ${i === page.page ? "btn-primary" : "btn-ghost"}" data-p="${i}">${i}</button>`;
  }
  el.innerHTML = html;
  el.querySelectorAll("button").forEach((b) =>
    b.addEventListener("click", () => {
      state.page = Number(b.dataset.p);
      loadMotifs();
    })
  );
}

async function openMotifDetail(slug) {
  try {
    const m = await apiFetch(`/api/v1/motifs/${slug}`);
    const isAdmin = state.user?.role === "admin";
    $("motifModalBody").innerHTML = `
      <div class="detail-grid">
        <img class="detail-img" src="${m.image_url || ""}" alt="${escapeHtml(m.name)}" />
        <div>
          <div class="motif-meta" style="margin-bottom:8px">
            <span class="tag">${m.craft_type.replace("_", " ")}</span>
            <span class="tag tag-cat">${m.category}</span>
          </div>
          <h2 style="margin-bottom:6px">${escapeHtml(m.name)}</h2>
          <p style="font-size:13px;color:var(--muted);margin:0 0 12px">📍 ${escapeHtml(m.origin_region)} · <em>${escapeHtml(m.technique)}</em></p>
          <p style="font-size:14px">${escapeHtml(m.description)}</p>
          <p style="font-size:13px"><strong>Colors:</strong> ${m.recommended_colors.map(escapeHtml).join(", ")}</p>
          <p style="font-size:13px"><strong>Occasions:</strong> ${m.occasions.map(escapeHtml).join(", ")}</p>
          <p style="font-size:12px;color:var(--muted)"><strong>Source:</strong> ${escapeHtml(m.source_reference)}</p>
          <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" id="saveMotifBtn">★ Save to Collection</button>
            <button class="btn btn-secondary btn-sm" id="designWithMotifBtn">✦ Design with this Motif</button>
            ${isAdmin ? `<button class="btn btn-danger btn-sm" id="deleteMotifBtn">Delete (Admin)</button>` : ""}
          </div>
        </div>
      </div>`;

    $("saveMotifBtn").addEventListener("click", () => {
      saveToCollection({
        type: "motif",
        title: m.name,
        note: `${m.craft_type.replace("_", " ")} · ${m.origin_region}`,
      });
    });
    $("designWithMotifBtn").addEventListener("click", () => {
      closeModal("motifModal");
      switchTab("studio");
      sendChat(`Create a modern-traditional design concept using the '${m.name}' (${m.craft_type.replace("_", " ")}) motif.`);
    });
    if (isAdmin) {
      $("deleteMotifBtn").addEventListener("click", async () => {
        if (!confirm(`Archive motif "${m.name}"?`)) return;
        await apiFetch(`/api/v1/motifs/${m.slug}`, { method: "DELETE" });
        closeModal("motifModal");
        showToast("Motif archived");
        loadMotifs();
      });
    }
    openModal("motifModal");
  } catch (err) {
    showToast(err.message);
  }
}

$("craftChips").querySelectorAll(".chip").forEach((c) =>
  c.addEventListener("click", () => {
    state.craft = c.dataset.craft;
    state.page = 1;
    $("craftChips").querySelectorAll(".chip").forEach((x) => x.classList.toggle("active", x === c));
    loadMotifs();
  })
);

$("categoryFilter").addEventListener("change", (e) => {
  state.category = e.target.value;
  state.page = 1;
  loadMotifs();
});

let searchTimer;
$("motifSearch").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    state.search = e.target.value.trim();
    state.page = 1;
    loadMotifs();
  }, 300);
});

$("openAddMotifBtn").addEventListener("click", () => openModal("addMotifModal"));

$("addMotifForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    name: fd.get("name"),
    slug: fd.get("slug"),
    craft_type: fd.get("craft_type"),
    category: fd.get("category"),
    origin_region: fd.get("origin_region"),
    technique: fd.get("technique"),
    recommended_colors: fd.get("recommended_colors").split(",").map((s) => s.trim()).filter(Boolean),
    occasions: fd.get("occasions").split(",").map((s) => s.trim()).filter(Boolean),
    description: fd.get("description") || "",
    source_reference: fd.get("source_reference") || "",
    image_url: fd.get("image_url") || null,
  };
  const errEl = $("addMotifError");
  errEl.classList.add("hidden");
  try {
    await apiFetch("/api/v1/motifs", { method: "POST", body: JSON.stringify(payload) });
    closeModal("addMotifModal");
    e.target.reset();
    showToast("Motif created!");
    loadMotifs();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
});

/* ---------- Knowledge RAG Explorer ---------- */
$("ragForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = $("ragQuery").value.trim();
  const mode = $("ragMode").value;
  const source = $("ragSource").value;
  const params = new URLSearchParams({ q, mode, limit: 5 });
  if (source) params.set("source", source);

  const out = $("ragResults");
  out.innerHTML = `<div class="empty-state">Searching pgvector chunks...</div>`;
  try {
    const hits = await apiFetch(`/api/v1/knowledge/search?${params}`);
    if (!hits.length) {
      out.innerHTML = `<div class="empty-state">No relevant chunks found in the verified knowledge base.</div>`;
      return;
    }
    out.innerHTML = hits
      .map(
        (h) => `
      <div class="rag-hit">
        <div class="rag-hit-head">
          <div>
            <span class="tag">${escapeHtml(h.source)}</span>
            <strong style="margin-left:8px">${escapeHtml(h.title)}</strong>
          </div>
          <span class="score-pill">Score: ${h.score}</span>
        </div>
        <p style="margin:0;font-size:13.5px;color:#333">${escapeHtml(h.content)}</p>
      </div>`
      )
      .join("");
  } catch (err) {
    out.innerHTML = `<div class="empty-state">Error: ${escapeHtml(err.message)}</div>`;
  }
});

$("reingestBtn").addEventListener("click", async () => {
  showToast("Re-ingesting knowledge docs into pgvector...");
  try {
    const res = await apiFetch("/api/v1/knowledge/ingest", { method: "POST" });
    showToast(`Ingested ${res.total} chunks (${res.craft_docs} docs + ${res.motifs} motifs)`);
  } catch (err) {
    showToast(err.message);
  }
});

/* ---------- Collections (Local Moodboard) ---------- */
function persistCollections() {
  localStorage.setItem("threadai_collections", JSON.stringify(state.collections));
  const total = state.collections.reduce((sum, c) => sum + c.items.length, 0);
  $("colBadge").textContent = total;
}

function saveToCollection(item) {
  const target = state.collections[0];
  target.items.unshift({ ...item, id: Date.now() });
  persistCollections();
  showToast(`Saved to "${target.name}"`);
}

$("newCollectionForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("newColName").value.trim();
  if (!name) return;
  state.collections.unshift({ id: String(Date.now()), name, items: [] });
  $("newColName").value = "";
  persistCollections();
  renderCollections();
  showToast(`Created collection "${name}"`);
});

function renderCollections() {
  const wrap = $("collectionsList");
  if (!state.collections.length) {
    wrap.innerHTML = `<div class="empty-state">No collections yet.</div>`;
    return;
  }
  wrap.innerHTML = state.collections
    .map(
      (c) => `
    <div class="col-card">
      <div class="col-head">
        <h3>${escapeHtml(c.name)}</h3>
        <span class="tag">${c.items.length} items</span>
      </div>
      ${
        c.items.length
          ? c.items
              .map(
                (it) => `
          <div class="col-item">
            <div>
              <strong>${escapeHtml(it.title)}</strong>
              <div style="color:var(--muted);font-size:12px">${escapeHtml(it.note)}</div>
            </div>
            <button class="btn btn-ghost btn-sm" onclick="removeColItem('${c.id}', ${it.id})" style="padding:2px 7px">✕</button>
          </div>`
              )
              .join("")
          : `<p style="font-size:12.5px;color:var(--muted)">Save motifs or AI concepts to populate this board.</p>`
      }
    </div>`
    )
    .join("");
}

window.removeColItem = (colId, itemId) => {
  const c = state.collections.find((x) => x.id === colId);
  if (c) c.items = c.items.filter((i) => i.id !== itemId);
  persistCollections();
  renderCollections();
};

/* ---------- Modal & Utils ---------- */
function openModal(id) { $(id).classList.remove("hidden"); }
function closeModal(id) { $(id).classList.add("hidden"); }
window.closeModal = closeModal;
window.switchTab = switchTab;

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------- Init ---------- */
persistCollections();
loadCurrentUser();
loadMotifs();
ensureAllMotifsLoaded();
