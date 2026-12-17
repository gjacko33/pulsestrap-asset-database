(() => {
  const DB = window.DB;
  const $ = (s) => document.querySelector(s);
  const view = $("#view");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const folderUrl = (id) => `https://drive.google.com/drive/folders/${id}`;
  const viewUrl = (id) => `https://drive.google.com/file/d/${id}/view`;
  const dlUrl = (id) => `https://drive.google.com/uc?export=download&id=${id}`;
  const dateFmt = (t) => new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const durFmt = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const PLAY = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.8v8.4L10 6z"/></svg>';
  const STRIP_MAX = 14;

  if (!DB || !DB.campaigns) {
    view.innerHTML = `<p class="empty"><strong>The asset list did not load.</strong>Run <code>python3 build.py</code> in this folder, then reload.</p>`;
    return;
  }
  DB.campaigns.forEach((c) => { c.slug = slug(c.name); c.assets.forEach((a) => (a.campaign = c)); });
  const ORDER = ["Ads", "Reels", "Instagram", "Email marketing", "Web assets", "Product photos", "Brand"];
  const CATS = ["All", ...ORDER.filter((c) => DB.campaigns.some((x) => x.category === c))];
  const KINDS = [["all", "All"], ["static", "Statics"], ["video", "Videos"], ["file", "Files"]];

  // state lives in the hash: #/<campaign-slug>?cat=Ads&kind=video&q=nurse
  const state = () => {
    const [path, qs = ""] = location.hash.replace(/^#\/?/, "").split("?");
    const p = new URLSearchParams(qs);
    return { camp: path || "", cat: p.get("cat") || "All", kind: p.get("kind") || "all", q: p.get("q") || "" };
  };
  const go = (patch) => {
    const s = { ...state(), ...patch };
    const p = new URLSearchParams();
    if (s.cat !== "All") p.set("cat", s.cat);
    if (s.kind !== "all") p.set("kind", s.kind);
    if (s.q) p.set("q", s.q);
    const qs = p.toString();
    location.hash = `/${s.camp}${qs ? "?" + qs : ""}`;
  };

  const matches = (a, s) => {
    if (s.kind !== "all" && a.kind !== s.kind) return false;
    if (!s.q) return true;
    const hay = `${a.name} ${a.file} ${a.ratio} ${a.campaign.name} ${a.kind}`.toLowerCase();
    return s.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w));
  };

  let current = []; // assets in the order shown, for the lightbox arrows

  const tile = (a) => {
    const i = current.push(a) - 1;
    const badge = a.kind === "video" ? `<span class="badge">${PLAY}${a.ext === "GIF" ? "GIF" : durFmt(a.dur)}</span>`
      : a.kind === "file" ? `<span class="badge">${esc(a.ext)}</span>` : "";
    let ar = a.w ? `${a.w} / ${a.h}` : a.tw ? `${a.tw} / ${a.th}` : "4 / 5";
    const tall = a.w && a.h / a.w > 1.9; // long emails: show the top as a 9:16 card
    if (tall) ar = "9 / 16";
    return `<button class="tile" type="button" data-i="${i}">
      <span class="ph${tall ? " tall" : ""}" style="aspect-ratio:${ar}"><img src="${esc(a.thumb)}" alt="" loading="lazy">${badge}</span>
      <span class="t-name" title="${esc(a.file)}">${esc(a.name)}</span>
      <span class="t-meta">${[a.sub && a.sub.replace(/\//g, " / ") + ",", a.ratio, a.kind === "video" ? "video" : a.ext.toLowerCase()].filter(Boolean).join(" ")}, ${a.mb < 0.1 ? "<0.1" : a.mb} MB</span>
    </button>`;
  };

  const counts = (list) => {
    const n = (k) => list.filter((a) => a.kind === k).length;
    return [n("static") && plural(n("static"), "static"), n("video") && plural(n("video"), "video"), n("file") && plural(n("file"), "file")].filter(Boolean).join(", ");
  };

  function renderChrome(s) {
    const all = DB.campaigns.flatMap((c) => c.assets).filter((a) => matches(a, { ...s, q: "" }));
    $("#cats").innerHTML = CATS.map((c) => {
      const n = c === "All" ? all.length : all.filter((a) => a.campaign.category === c).length;
      return `<button class="tab" role="tab" data-cat="${esc(c)}" aria-selected="${c === s.cat}">${esc(c)}<span class="num">${n}</span></button>`;
    }).join("");
    $("#kinds").innerHTML = KINDS.map(([k, l]) => `<button type="button" role="radio" data-kind="${k}" aria-checked="${k === s.kind}">${l}</button>`).join("");
    if (document.activeElement !== $("#q")) $("#q").value = s.q;
  }

  function renderHome(s) {
    const camps = DB.campaigns.filter((c) => s.cat === "All" || c.category === s.cat);
    let html = "";
    if (s.q) {
      const hits = camps.flatMap((c) => c.assets).filter((a) => matches(a, s));
      html += `<div class="page-head"><div><h1>${plural(hits.length, "result")}</h1><p>For “${esc(s.q)}”${s.cat !== "All" ? " in " + esc(s.cat) : ""}</p></div>
        <button class="btn" type="button" data-clear>Clear search</button></div>`;
      html += hits.length ? `<div class="grid">${hits.map(tile).join("")}</div>`
        : `<p class="empty"><strong>Nothing matches “${esc(s.q)}”.</strong>Try a campaign name, a ratio like 4:5, or clear the search.</p>`;
      return html;
    }
    const total = camps.flatMap((c) => c.assets).filter((a) => matches(a, s));
    html += `<div class="page-head"><div><h1>${s.cat === "All" ? "All campaigns" : esc(s.cat)}</h1>
      <p>${plural(camps.length, "campaign")}, ${counts(total) || "no assets"}. Straight from the client Drive.</p></div></div>`;
    const groups = s.cat === "All" ? CATS.slice(1) : [s.cat];
    for (const g of groups) {
      const list = camps.filter((c) => c.category === g);
      // numbered folders (email flows) keep their order; the rest show the newest first
      list.sort(list.every((c) => /^\d/.test(c.name)) ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.updated - a.updated);
      const rows = list.map((c) => {
        const as = c.assets.filter((a) => matches(a, s));
        if (!as.length) return "";
        const more = as.length > STRIP_MAX ? `<a class="btn btn-sm btn-ghost" href="#/${c.slug}">See all ${as.length}</a>` : "";
        return `<section class="camp" aria-labelledby="c-${c.slug}">
          <div class="camp-head"><div>
            <h2 id="c-${c.slug}"><a href="#/${c.slug}">${esc(c.name)}</a></h2>
            <p class="camp-meta">${counts(as)}. Updated ${dateFmt(c.updated)}</p></div>
            <div class="camp-actions">${more}<a class="btn btn-sm" href="${folderUrl(c.id)}" target="_blank" rel="noopener">Open folder</a></div>
          </div>
          <div class="strip">${as.slice(0, STRIP_MAX).map(tile).join("")}</div>
        </section>`;
      }).join("");
      if (rows) html += (groups.length > 1 ? `<h2 class="cat-head">${esc(g)}</h2>` : "") + rows;
    }
    return html;
  }

  function renderCampaign(c, s) {
    const as = c.assets.filter((a) => matches(a, s));
    const part = (kind, title) => {
      const l = as.filter((a) => a.kind === kind);
      return l.length ? `<h2 class="sub-head">${title} <span class="num t-meta">${l.length}</span></h2><div class="grid">${l.map(tile).join("")}</div>` : "";
    };
    return `<div class="page-head"><div>
        <a class="crumb" href="#/${s.cat !== "All" ? "?cat=" + encodeURIComponent(s.cat) : ""}">${esc(c.category)}</a>
        <h1>${esc(c.name)}</h1><p>${counts(as) || "Nothing of this type"}. Updated ${dateFmt(c.updated)}</p></div>
        <a class="btn btn-primary" href="${folderUrl(c.id)}" target="_blank" rel="noopener">Open folder in Drive</a></div>
      ${part("static", "Statics")}${part("video", "Videos")}${part("file", "Files")}
      ${as.length ? "" : `<p class="empty"><strong>No ${{ video: "videos", static: "statics", file: "files" }[s.kind]} in this campaign.</strong>Switch the type to All.</p>`}`;
  }

  function render() {
    const s = state();
    current = [];
    renderChrome(s);
    const c = s.camp && DB.campaigns.find((x) => x.slug === s.camp);
    view.innerHTML = c ? renderCampaign(c, s) : renderHome(s);
    document.title = c ? `${c.name} · PulseStrap Asset Database` : "PulseStrap Asset Database";
  }

  // lightbox
  const lb = $("#lb");
  let idx = 0;
  function openLb(i) {
    idx = i;
    const a = current[i];
    const media = $("#lbMedia");
    // videos play from the site's own small preview (works on phones); GIFs loop silently like the original
    const tall = a.kind === "static" && a.w && a.h / a.w > 1.9; // long emails scroll at readable width
    media.classList.toggle("scroll", tall);
    media.scrollTop = 0;
    media.innerHTML = a.preview
      ? `<video src="${esc(a.preview)}" poster="${esc(a.thumb)}" controls playsinline preload="metadata"
          ${a.ext === "GIF" ? "autoplay muted loop" : "autoplay"} aria-label="${esc(a.name)}"></video>`
      : a.kind === "video" && a.id
        ? `<iframe src="https://drive.google.com/file/d/${a.id}/preview" allow="autoplay; fullscreen" title="${esc(a.name)}"></iframe>`
        : `<img src="${esc(a.thumb)}" alt="${esc(a.name)}">`;
    $("#lbCamp").textContent = `${a.campaign.category} / ${a.campaign.name}${a.sub ? " / " + a.sub : ""}`;
    $("#lbName").textContent = a.name;
    $("#lbFile").textContent = a.file;
    const rows = [["Type", `${{ video: "Video", static: "Static", file: "File" }[a.kind]} (${a.ext})`], ["Ratio", a.ratio && a.ratio.includes(":") ? a.ratio : ""], ["Size", a.w ? `${a.w} × ${a.h}` : ""],
      ["Length", a.kind === "video" && a.dur ? durFmt(a.dur) : ""], ["File", `${a.mb < 0.1 ? "<0.1" : a.mb} MB`], ["Updated", dateFmt(a.modified)]];
    $("#lbSpecs").innerHTML = rows.filter((r) => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    const set = (el, href) => { el.href = href || "#"; el.setAttribute("aria-disabled", href ? "false" : "true"); };
    set($("#lbDl"), a.id && dlUrl(a.id));
    set($("#lbView"), a.id && viewUrl(a.id));
    set($("#lbFolder"), a.folder && folderUrl(a.folder));
    $("#lbCopy").textContent = "Copy link";
    $("#lbPos").textContent = `${i + 1} of ${current.length}`;
    $("#lbPrev").disabled = i === 0;
    $("#lbNext").disabled = i === current.length - 1;
    if (!lb.open) lb.showModal();
  }
  const step = (d) => { const n = idx + d; if (n >= 0 && n < current.length) openLb(n); };
  $("#lbClose").onclick = () => lb.close();
  $("#lbPrev").onclick = () => step(-1);
  $("#lbNext").onclick = () => step(1);
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener("close", () => ($("#lbMedia").innerHTML = ""));
  lb.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); });
  $("#lbCopy").onclick = async () => {
    const a = current[idx];
    try { await navigator.clipboard.writeText(viewUrl(a.id)); $("#lbCopy").textContent = "Link copied"; }
    catch { $("#lbCopy").textContent = "Copy failed, use View in Drive"; }
  };

  // events
  view.addEventListener("click", (e) => {
    const t = e.target.closest(".tile");
    if (t) return openLb(+t.dataset.i);
    if (e.target.closest("[data-clear]")) go({ q: "" });
  });
  $("#cats").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (b) go({ cat: b.dataset.cat, camp: "" }); });
  $("#kinds").addEventListener("click", (e) => { const b = e.target.closest("[data-kind]"); if (b) go({ kind: b.dataset.kind }); });
  let qt;
  $("#q").addEventListener("input", (e) => { clearTimeout(qt); qt = setTimeout(() => go({ q: e.target.value.trim(), camp: "" }), 200); });
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  view.addEventListener("load", (e) => e.target.tagName === "IMG" && e.target.closest(".strip") && fade(e.target.closest(".strip")), true);

  const tabs = $("#cats");
  // tab row and filmstrips: fade whichever edge has more behind it
  const fade = (el) => {
    el.classList.toggle("more-l", el.scrollLeft > 2);
    el.classList.toggle("more-r", el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };
  const edges = () => [tabs, ...document.querySelectorAll(".strip")].forEach(fade);
  tabs.addEventListener("scroll", () => fade(tabs), { passive: true });
  view.addEventListener("scroll", (e) => e.target.classList?.contains("strip") && fade(e.target), { passive: true, capture: true });
  window.addEventListener("resize", edges);
  const showTab = () => { const t = tabs.querySelector('[aria-selected="true"]'); if (t) tabs.scrollLeft = t.offsetLeft - (tabs.clientWidth - t.offsetWidth) / 2 - tabs.offsetLeft; edges(); };
  window.addEventListener("hashchange", showTab);

  // small screens: the tall header slides away on scroll down and comes back on scroll up
  const bar = $(".topbar");
  let lastY = 0;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    const small = window.matchMedia("(max-width: 60rem)").matches;
    bar.classList.toggle("away", small && y > lastY && y > bar.offsetHeight);
    lastY = y;
  }, { passive: true });

  $("#rootLink").href = folderUrl(DB.root);
  $("#built").textContent = `Synced from Google Drive on ${new Date(DB.built * 1000).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}.`;
  render();
  showTab();
})();
