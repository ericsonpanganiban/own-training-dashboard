// Views: Trainer view (the owner: everything) and Team Lead view (people the owner lists in Settings › Team Leads,
// read-only). Anyone else who opens the dashboard gets a "No access" page. The Agent view was removed.
// collect() below builds one trainee's scorecard data; the Team Lead view draws it with AgentCard (render.js).
(function () {
  "use strict";
  if (typeof APPS === "undefined" || APPS.noaccess) return;
  const esc = (s) => escapeHtml(String(s == null ? "" : s));
  const num = (v) => String(Math.round(v * 100) / 100);
  const dshort = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
  const cc = () => window.CoachingCompass;
  const inactive = (t) => (typeof isInactive === "function" ? isInactive(t) : t.cohort_status === "inactive");

  // ---- The current view ----
  const state = { mode: "trainer", agentId: "" };
  const subs = new Set();
  const roster = () => {
    const d = cc() && cc().data();
    return d ? d : { cohorts: [], trainees: [] };
  };
  const cohortOf = (id) => roster().cohorts.find((c) => (c.trainee_ids || []).includes(id)) || null;
  // Trainer view is for the owner only; listed Team Leads get the Team Lead view; anyone else gets "No access".
  const isOwner = () => !!(window.TrainerWS && window.TrainerWS.isOwner);
  const canSwitch = () => isOwner();
  // Team Leads: people the owner listed in Settings › Team Leads (config/team_leads). They get the Team Lead view only.
  let tlIds = [];
  const isTL = () => !isOwner() && !!(window.TrainerWS && window.TrainerWS.id && tlIds.includes(window.TrainerWS.id));
  const loadTLs = () => (window.claude && window.claude.use ? window.claude.use("db") : Promise.resolve(null))
    .then((db) => (db ? db.doc("config/team_leads").get() : null))
    .then((snap) => { tlIds = snap && snap.exists && Array.isArray((snap.data() || {}).ids) ? snap.data().ids.map(String) : []; }, () => {});
  window.TrainerView = {
    get mode() { return state.mode; },
    get agentId() { return state.agentId; },
    canSwitch,
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    set(mode, agentId) {
      const want = mode === "tl" ? "tl" : "trainer";
      const m = isOwner() ? want : isTL() ? "tl" : "none";
      const changed = m !== state.mode;
      state.mode = m;
      document.body.classList.toggle("agent-mode", m === "none");
      document.body.classList.toggle("tl-mode", m === "tl");
      if (typeof applySettings === "function") applySettings();
      subs.forEach((f) => { try { f(changed); } catch (e) {} });
    },
  };

  // ---- The scorecard: collect one agent's numbers into a plain object, and draw it with AgentCard.html ----
  const DAYLBL = { ontime: "On time", late25: "Late (.25)", late50: "Late (.50)", late75: "Late (.75)", late100: "Late (1.00)", absent: "Absent", ncns: "No call, no show" };
  function goalsOf(cohort) {
    const g = (cohort && cohort.team_goals) || {};
    const n = (k) => (g[k] !== "" && g[k] != null && !isNaN(Number(g[k])) ? Number(g[k]) : null);
    return { qa: n("qa"), speed: n("speed"), attendance: n("attendance"), quiz: n("quiz"), spot: n("spot") };
  }
  async function collect(t, withQuiz) {
    const c = cohortOf(t.id);
    const api = cc();
    const perf = api.traineePerformance(t.id);
    const sp = api.traineeSpeed(t.id);
    const spot = api.traineeSpot(t.id);
    const pts = window.TrainerAttendance && window.TrainerAttendance.points && c ? window.TrainerAttendance.points(c.id, t.id) : null;
    const speeds = sp.weeks.map((w) => w.value).filter((v) => v != null);
    const days = (c && c.attendance_days && c.attendance_days[t.id]) || {};
    const graded = Object.keys(days).filter((k) => days[k]);
    let quiz = null;
    if (withQuiz && window.TrainerQuiz && window.TrainerQuiz.traineeResults) {
      const q = await window.TrainerQuiz.traineeResults(t.id).catch(() => null);
      if (q) quiz = { avg: q.avg, weighted: q.weighted, taken: q.taken, items: (q.items || []).filter((x) => x.pct != null).map((x) => ({ title: x.title, week: x.week || 0, pct: x.pct, passing: x.passing, date: x.sent_at || "", answers: (x.answers || []).map((a) => ({ q: String(a.question || "").slice(0, 600), a: String(a.answer || "").slice(0, 600), ok: a.correct, key: String(a.key || "").slice(0, 600), why: String(a.why || "").slice(0, 600) })) })) };
    }
    // Pass/fail projection: a status set by hand wins (pass or fail only), else the automatic check against the class goals.
    let projection = null;
    const manual = t.trainee_status && t.trainee_status.mode === "manual" ? t.trainee_status.value : "";
    const L = (x) => String(x == null ? "" : x).slice(0, 400);
    if (manual === "pass" || manual === "fail") projection = { status: manual, auto: false, checks: [] };
    else if (!manual && c && typeof evaluateTrainee === "function" && typeof hasGoals === "function" && hasGoals(c)) {
      const qmap = quiz && quiz.taken ? { [t.id]: { taken: quiz.taken, avg: quiz.avg, weighted: quiz.weighted } } : null;
      try {
        const ev = evaluateTrainee(c, t, qmap);
        if (ev && ev.status) projection = { status: ev.status, auto: true, checks: ev.checks.map((k) => ({ label: k.label, unit: k.unit, dir: k.dir, goal: k.goal, value: k.value, met: k.met })), skipped: ev.skipped || [] };
      } catch (e) {}
    }
    // What to work on, from the analyses the trainer already ran (QA across weeks, spot checks, quizzes).
    const an = api.traineeAnalyses ? api.traineeAnalyses(t.id) : {};
    const improve = [];
    if (an.qa) improve.push({ area: "QA", at: an.qa.at || "", focus: (an.qa.coaching_focus || []).map(L), items: (an.qa.persistent_issues || []).map((x) => ({ title: L(x.issue), detail: L(x.detail) })), trend: L(an.qa.trend) });
    if (an.spot) improve.push({ area: "Spot checks", at: an.spot.at || "", focus: (an.spot.coaching_focus || []).map(L), items: (an.spot.repeated_mistakes || []).map((x) => ({ title: L(x.mistake), detail: x.times ? `Seen ${x.times} times` : "" })), trend: L(an.spot.trend) });
    if (an.quiz) improve.push({ area: "Quizzes", at: an.quiz.at || "", focus: (an.quiz.focus || []).map(L), items: (an.quiz.opportunities || []).map((x) => ({ title: L(x.topic), detail: L(x.detail) })), trend: L(an.quiz.trend) });
    return {
      v: 1,
      projection,
      improve,
      name: t.name || "Agent",
      cohort: c ? c.name : "",
      started: c ? c.training_start_date || "" : "",
      inactive: inactive(t),
      photo: typeof t.photo === "string" && t.photo.indexOf("data:image/") === 0 ? t.photo : "",
      lead: String(t.team_lead || (c && c.team_lead) || "").trim(),
      dept: String(t.department || (c && c.department) || "").trim(),
      goals: goalsOf(c),
      att: { points: pts, graded: graded.length, late: graded.filter((k) => days[k] !== "ontime").sort((a, b) => +a - +b).map((k) => ({ day: k, label: DAYLBL[days[k]] || days[k] })) },
      qa: { pass: perf.weeks.reduce((a, w) => a + w.pass, 0), total: perf.weeks.reduce((a, w) => a + w.total, 0), weeks: perf.weeks.map((w) => ({ week: w.week, pass: w.pass, total: w.total, strengths: (w.brief && w.brief.strengths) || [], issues: (w.brief && w.brief.recurring_issues) || [] })) },
      speed: { avg: speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : null, weeks: sp.weeks.map((w) => ({ week: w.week, value: w.value, hours: w.hours, tickets: w.tickets })) },
      quiz,
      spot: { avg: spot.avg, count: spot.count, items: spot.nesting.map((x) => ({ date: x.created_at, score: x.score, ticket: x.ticket, comms: x.comms, resolution: x.resolution, ack: x.reply || x.ack_at ? "ack" : x.slack_sent_at ? "wait" : "none" })) },
      coaching: (t.coaching_sends || []).slice().reverse().map((x) => ({ date: x.sent_at, label: x.label, ack: !!(x.reply || x.ack_at) })),
      generated_at: new Date().toISOString(),
    };
  }

  // Draws the scorecard for one agent into `el`, then fills in quizzes when they have loaded.
  async function mount(el, traineeId) {
    const t = roster().trainees.find((x) => x.id === traineeId);
    if (!t) {
      el.innerHTML = `<p class="ag-empty">Pick an agent to see their scorecard.</p>`;
      return;
    }
    if (inactive(t)) {
      el.innerHTML = `<p class="ag-empty">This profile isn't available. ${esc(t.name || "This agent")} is marked Inactive, so their Agent view is turned off.</p>`;
      return;
    }
    el.dataset.agent = traineeId;
    const sig = (h) => h.replace(/<p class="ag-foot">[\s\S]*?<\/p>/, "");
    const paint = (data) => {
      const h = AgentCard.html(data);
      if (sig(h) === sig(el.innerHTML)) return; // nothing new: keep open answer lists as they are
      const open = [...el.querySelectorAll("details[open] summary")].map((x) => x.textContent);
      el.innerHTML = h;
      el.querySelectorAll("details summary").forEach((x) => { if (open.includes(x.textContent)) x.parentElement.open = true; });
    };
    paint(await collect(t, false));
    const refresh = async () => {
      if (!el.isConnected || el.dataset.agent !== traineeId) return false;
      const cur = roster().trainees.find((x) => x.id === traineeId) || t;
      const full = await collect(cur, true);
      if (el.isConnected && el.dataset.agent === traineeId) paint(full);
      return true;
    };
    await refresh();
    // Keep it current: new quiz results, QA, Speed and spot checks show up without a reload.
    if (el._agStop) el._agStop();
    const offs = [];
    const kick = () => { refresh().then((alive) => { if (!alive) stop(); }); };
    const stop = () => { offs.forEach((f) => { try { f(); } catch (e) {} }); offs.length = 0; el._agStop = null; };
    if (cc()) offs.push(cc().onChange(kick));
    if (window.TrainerQuiz && window.TrainerQuiz.onChange) offs.push(window.TrainerQuiz.onChange(kick));
    const timer = setInterval(() => { if (!document.hidden) kick(); }, 60000);
    offs.push(() => clearInterval(timer));
    const vis = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", vis);
    offs.push(() => document.removeEventListener("visibilitychange", vis));
    el._agStop = stop;
  }
  window.AgentScorecard = { mount, collect };

  // ---- Anyone who is neither the owner nor a listed Team Lead: no access ----
  APPS.noaccess = {
    title: "Trainer Desk",
    icon: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    color: "#64748b",
    render(el) {
      el.innerHTML = `<div class="ag-gate"><h2>No access</h2><p>This dashboard is only for the trainer and the Team Leads they've added. If you're a Team Lead, ask the trainer to add you in Settings › Team Leads, then open this link again.</p></div>`;
    },
  };

  // ---- The Trainer | Team Lead switch in the menu bar ----
  const right = document.querySelector(".menubar-right");
  if (right) {
    const sw = document.createElement("span");
    sw.className = "view-switch";
    sw.setAttribute("role", "group");
    sw.setAttribute("aria-label", "View");
    sw.innerHTML = `<button type="button" data-view="trainer">Trainer view</button><button type="button" data-view="tl">Team Lead view</button>`;
    right.insertBefore(sw, right.firstChild);
    const paint = () => {
      sw.hidden = !canSwitch();
      sw.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.view === state.mode));
    };
    sw.addEventListener("click", (e) => {
      const b = e.target.closest("[data-view]");
      if (b && b.dataset.view !== state.mode) window.TrainerView.set(b.dataset.view);
    });
    window.TrainerView.onChange(paint);
    paint();
    if (window.TrainerWS && window.TrainerWS.ready) window.TrainerWS.ready.then(paint, paint);
  }

  // Switching view swaps the taskbar and the open pages, with no reload.
  window.TrainerView.onChange((changed) => {
    if (!changed) return;
    [...openWindows.keys()].forEach((id) => closeApp(id));
    const brand = document.querySelector(".brand");
    if (brand) brand.textContent = state.mode === "none" ? "Trainer Desk" : state.mode === "tl" ? "Team Lead view" : appRole() === "manager" ? "Training Manager" : "Trainer";
    rebuildDock();
    const ids = visibleAppIds();
    const first = state.mode === "none" ? "noaccess" : state.mode === "tl" ? "tlview" : ids.includes("today") ? "today" : ids[0];
    if (first && APPS[first]) openApp(first);
  });

  {
    const lock = () => loadTLs().then(() => { if (!isOwner()) window.TrainerView.set(isTL() ? "tl" : "none"); });
    if (window.TrainerWS && window.TrainerWS.ready) window.TrainerWS.ready.then(() => setTimeout(lock, 300), () => setTimeout(lock, 300));
  }
  try { if (document.querySelector(".dock-item") && typeof rebuildDock === "function") rebuildDock(); } catch (e) {}
})();
