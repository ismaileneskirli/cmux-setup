// The background collector prepends 'saved' with quota windows and local display metadata.
// cmux owns workspace selection, tab prompts, and agent lifecycle signals.
const workspaces = () => data.workspaces() || [];
const lower = id => String(id || "").toLowerCase();
const pins = new Map(Object.entries(saved.pins).map(([id, p]) => [lower(id), p]));
const metrics = new Map(Object.entries(saved.metrics).map(([id, m]) => [lower(id), m]));
const header = value => Text(value).font(11).weight("semibold");
const detail = value => Text(value).font(10).secondary();
const section = nodes => VStack({alignment: "leading", spacing: 4}, nodes).padding(5);

function liveAgents(w) {
  const panels = new Set((w.tabs || []).flatMap(t => [lower(t.id), lower(t.surfaceId)]));
  panels.delete("");
  const latest = new Map();
  for (const entry of (w.agents || [])) {
    let a = entry;
    const panel = lower(a.panelId || a.surfaceId);
    if (!panel || !panels.has(panel)) continue;
    // A completed turn can reach the hook ledger after cmux last updated this row.
    const hook = metrics.get(panel);
    if (hook?.session === a.id && hook.status && hook.at >= a.lastActivityAt) {
      a = {...a, status:hook.status, lastActivityAt:hook.at};
    }
    const old = latest.get(panel);
    if (!old || a.lastActivityAt > old.lastActivityAt) latest.set(panel, a);
  }
  return [...latest.values()];
}

function working(agents) {
  const ids = new Set();
  for (const a of agents) {
    if (a.status === "working") ids.add(a.id);
    for (const child of (a.children || [])) if (child.running) ids.add(child.id);
  }
  return ids.size;
}

function prompt(t) {
  if (!t) return "";
  const p = pins.get(lower(t.id)) || pins.get(lower(t.surfaceId));
  if (p && (!t.latestPrompt || p.at >= Math.floor(t.latestAt || 0))) return p.prompt;
  return t.latestPrompt || "";
}

function windowText(limits, key, now) {
  const w = limits.windows[key];
  const label = key === "7d" ? "Week" : "5h";
  if (!w) return label + (limits.at && now - limits.at <= 300 ? " n/a" : " —");
  if (w.end <= now) return label + " · refreshing";
  const stale = now - w.at > 300;
  return label + " " + w.left + "%" + (stale ? " (cached)" : "");
}

function timeLabel(epoch, day) {
  const d = new Date(epoch * 1000);
  const pad = n => String(n).padStart(2, "0");
  return (day ? ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()] + " " : "") +
    pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function limitRow(name, epoch) {
  const limits = saved.limits[name];
  return VStack({alignment: "leading", spacing: 2}, [
    HStack({spacing: 6}, [
      header(name).color(name === "Claude" ? "#C4A7E7" : "#9CCFD8"),
      Text(() => ["5h","7d"].map(k => windowText(limits,k,epoch())).join(" · ")).font(11).monospaced(),
      Spacer(),
    ]),
    detail(() => {
      const now = epoch();
      const resets = ["5h","7d"].filter(k => limits.windows[k] && limits.windows[k].end > now)
        .map(k => timeLabel(limits.windows[k].end, k === "7d"));
      const last = Math.max(limits.at || 0, ...Object.values(limits.windows).map(w => w.at || 0));
      const reset = resets.length ? "Resets " + resets.join(" · ") : "";
      return [reset, last ? "Checked " + timeLabel(last,false) : "Awaiting provider update"].filter(Boolean).join(" · ");
    }),
  ]);
}

sidebar(() => {
  const selected = computed(() => workspaces().find(w => w.selected));
  const tab = computed(() => (selected()?.tabs || []).find(t => t.focused));
  const roster = computed(() => workspaces().flatMap(w => liveAgents(w).map(a => ({...a, workspace: w.id, workspaceTitle: w.title}))));
  const epoch = computed(() => (data.clock() || {}).epoch || Math.floor(Date.now()/1000));
  const [group, setGroup] = signal("");
  const [notesOpen, setNotesOpen] = signal(false);
  const [expandedPrompt, setExpandedPrompt] = signal("");
  const expanded = () => !!tab() && expandedPrompt() === tab().id;
  function bucket(a) {
    if (a.status === "working" || (a.children || []).some(c => c.running)) return "working";
    if (Date.now()/1000 - a.lastActivityAt > 172800) return "stale";
    return a.status === "needs_input" ? "waiting" : "done";
  }
  const groupButton = key => Text(() => {
    const agents = roster().filter(a => bucket(a) === key);
    const mb = key === "stale" ? agents.reduce((sum,a) => sum + (saved.staleMB[a.pid] || 0), 0) : 0;
    return key + " " + agents.length + (mb ? " · " + (mb >= 1024 ? (mb/1024).toFixed(1)+"G" : mb+"M") : "");
  })
    .font(10).color(() => group() === key ? "accent" : "secondary")
    .onTap(() => setGroup(group() === key ? "" : key));
  function details() {
    const t = tab();
    if (!t) return "";
    const a = liveAgents(selected()).find(a => lower(a.panelId) === lower(t.id) || lower(a.surfaceId) === lower(t.id));
    const info = metrics.get(lower(t.id));
    const m = a && info?.session === a.id ? info : undefined;
    return [a?.name, m?.model, m?.usage].filter(Boolean).join(" · ");
  }
  return VStack({alignment: "leading", spacing: 4}, [
    section([
      HStack([header(() => { const n = working(roster()); return n + (n === 1 ? " agent working" : " agents working"); }).color("#9CCFD8").onTap(() => setGroup(group() === "working" ? "" : "working")), Spacer()]),
      HStack({spacing: 9}, [groupButton("waiting"), groupButton("done"), groupButton("stale")]),
      ForEach({items: () => group() ? roster().filter(a => bucket(a) === group()).sort((a,b) =>
        group() === "done" ? b.lastActivityAt-a.lastActivityAt : a.lastActivityAt-b.lastActivityAt) : [], key: a => a.id},
        item => Text(() => item().workspaceTitle + " · " + (item().title || item().name)).font(10).lineLimit(1)
          .onTap(() => {
            cmux("workspace.select", {workspace_id:item().workspace});
            cmux("surface.focus", {workspace_id:item().workspace, surface_id:item().surfaceId || item().panelId});
          })),
    ]),
    Divider(),
    section([detail("Usage remaining"), limitRow("Claude",epoch), limitRow("Codex",epoch)]),
    Divider(),
    section([
      HStack([
        header("Latest prompt"), Spacer(),
        detail(() => prompt(tab()).length > 100 ? (expanded() ? "Less" : "More") : "")
          .onTap(() => setExpandedPrompt(expanded() ? "" : tab()?.id)),
      ]),
      Text(() => prompt(tab()) || "No prompt in this terminal").font(12).lineLimit(() => expanded() ? 300 : 6),
      detail(() => [tab()?.title, tab()?.branch || selected()?.branch].filter(Boolean).join(" · ")).lineLimit(1),
      detail(details).lineLimit(2),
    ]),
    Divider(),
    Reorderable({items:workspaces, key:w=>w.id, spacing:2,
      onMove:(id,index)=>cmux("workspace.reorder",{workspace_id:id,index})}, item =>
      VStack({alignment:"leading", spacing:2}, [
        HStack({spacing:5}, [
          Text(() => item().title).font(13).weight(() => item().selected ? "semibold" : "regular").lineLimit(1),
          Spacer(),
          Text(() => {
            const agents = liveAgents(item());
            const run = working(agents), wait = agents.filter(a => a.status === "needs_input").length;
            return [run ? "▶ " + run : "", wait ? "⏸ " + wait : "", item().unread ? "● " + item().unread : ""].filter(Boolean).join("  ");
          }).font(10).color("#9CCFD8"),
        ]),
        detail(() => item().branch ? item().branch + (item().dirty ? " •" : "") : item().tabCount + " tabs").lineLimit(1),
      ]).padding(6).background(() => item().selected ? "#C4A7E721" : "clear").cornerRadius(7)
      .onTap(() => cmux("workspace.select",{workspace_id:item().id}))),
    Divider(),
    section([
      HStack([
        header(() => (notesOpen() ? "▾ " : "▸ ") + "Notes").onTap(() => setNotesOpen(!notesOpen())),
        Spacer(), detail("Edit").onTap(() => openURL(saved.notesURL)),
      ]),
      ForEach({items:() => notesOpen() ? saved.notes.map((text,i)=>({text,i})) : [], key:n=>String(n.i)},
        item => detail(() => item().text).lineLimit(2)),
      detail(() => notesOpen() && saved.more ? "+" + saved.more + " more" : ""),
    ]),
  ]);
});
