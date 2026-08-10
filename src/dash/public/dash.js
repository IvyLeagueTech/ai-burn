function fmt(n, digits = 0) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
  }).format(n);
}

function money(n) {
  return `$${fmt(n, 2)}`;
}

function tokensLabel(n) {
  if (n >= 1e9) return `${fmt(n / 1e9, 2)}B`;
  if (n >= 1e6) return `${fmt(n / 1e6, 1)}M`;
  if (n >= 1e3) return `${fmt(n / 1e3, 1)}K`;
  return fmt(n);
}

function clearInvalidMarkers() {
  for (const el of document.querySelectorAll('[aria-invalid="true"]')) {
    el.removeAttribute("aria-invalid");
    if (el.getAttribute("aria-describedby") === "form-error") {
      el.removeAttribute("aria-describedby");
    }
  }
}

function setError(message, focusEl = null) {
  const el = document.getElementById("form-error");
  if (!el) return;
  clearInvalidMarkers();
  if (!message) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = message;
  if (focusEl) {
    focusEl.setAttribute("aria-invalid", "true");
    focusEl.setAttribute("aria-describedby", "form-error");
    focusEl.focus();
  } else {
    el.focus();
  }
}

async function load(days) {
  const status = document.getElementById("status");
  setError("");
  if (status) status.textContent = "Loading…";
  const res = await fetch(`/api/summary?days=${days}`);
  if (!res.ok) throw new Error(`Could not load summary (HTTP ${res.status})`);
  const data = await res.json();
  render(data);
  if (status) {
    status.textContent = `Showing ${data.meta.since.slice(0, 10)} to ${data.meta.until.slice(0, 10)}`;
  }
}

function render(data) {
  const k = data.kpis;
  const kpis = document.getElementById("kpis");
  if (kpis) {
    const unattrHigh = k.unattributedPct > 50;
    kpis.innerHTML = [
      kpi("Events", fmt(k.events)),
      kpi("Total tokens", tokensLabel(k.totalTokens)),
      kpi("On-demand spend", money(k.chargedUsd)),
      kpi("Human minutes", fmt(k.humanMinutes, 0)),
      kpi(
        "Unattributed share",
        unattrHigh
          ? `${fmt(k.unattributedPct, 0)}% (high)`
          : `${fmt(k.unattributedPct, 0)}%`,
        unattrHigh,
      ),
    ].join("");
  }

  const chart = document.getElementById("chart");
  const chartTable = document.getElementById("chart-table");
  const days = data.byDay || [];
  if (chart) {
    const max = Math.max(...days.map((d) => Number(d.tokens)), 1);
    chart.innerHTML = days
      .map((d) => {
        const h = Math.max(2, (Number(d.tokens) / max) * 100);
        return `<div class="bar" style="height:${h}%"></div>`;
      })
      .join("");
  }
  if (chartTable) {
    chartTable.innerHTML = table(
      "Daily totals",
      ["Day", "Events", "Tokens", "On-demand $"],
      days.map((d) => [
        d.day,
        fmt(d.events),
        tokensLabel(Number(d.tokens)),
        money(Number(d.chargedUsd)),
      ]),
      { describedBy: "chart-help" },
    );
  }

  const models = document.getElementById("models");
  if (models) {
    models.innerHTML = table(
      "Usage by model",
      ["Model", "Events", "On-demand $"],
      data.byModel.map((m) => [m.model, fmt(m.events), money(m.chargedUsd)]),
    );
  }

  const projects = document.getElementById("projects");
  if (projects) {
    projects.innerHTML = table(
      "Usage by project",
      ["Project", "Events", "On-demand $", "Human min"],
      data.byProject.map((p) => [
        p.projectId,
        fmt(p.events),
        money(p.chargedUsd),
        fmt(p.humanMinutes, 0),
      ]),
    );
  }

  const sessions = document.getElementById("sessions");
  if (sessions) {
    sessions.innerHTML = table(
      "Recent work sessions",
      ["Started", "Project", "Minutes", "Outcome", "Work"],
      data.sessions.map((s) => [
        String(s.started_at).slice(0, 16).replace("T", " "),
        s.project_id,
        s.human_minutes ?? "—",
        s.outcome,
        s.work_item ?? "—",
      ]),
    );
  }

  const meta = document.getElementById("meta");
  if (meta) {
    meta.innerHTML = `
      <p><strong>Database path</strong><br>${escapeHtml(data.meta.dbPath)}</p>
      <p><strong>Projects config</strong><br>${escapeHtml(data.meta.projectsPath)}</p>
      <p><strong>Projected on-demand (30d)</strong><br>${money(data.projection.projectedPeriodUsd)}</p>
    `;
  }
}

function kpi(label, value, warn = false) {
  return `<div class="kpi${warn ? " kpi-warn" : ""}"><div class="mt-0.5 text-sm text-muted">${escapeHtml(label)}</div><div class="kpi-value text-[1.45rem] font-semibold tabular-nums">${escapeHtml(String(value))}</div></div>`;
}

function table(caption, headers, rows, opts = {}) {
  if (!rows.length) {
    return `<p class="font-mono text-sm text-muted">No rows in this window.</p>`;
  }
  const describedBy = opts.describedBy
    ? ` aria-describedby="${escapeHtml(opts.describedBy)}"`
    : "";
  const head = headers
    .map((h, i) => `<th scope="col" class="${i ? "num" : ""}">${escapeHtml(h)}</th>`)
    .join("");
  const body = rows
    .map(
      (r) =>
        `<tr>${r
          .map((c, i) => {
            const tag = i === 0 ? "th" : "td";
            const scope = i === 0 ? ' scope="row"' : "";
            const cls = i ? ' class="num"' : "";
            return `<${tag}${scope}${cls}>${escapeHtml(String(c))}</${tag}>`;
          })
          .join("")}</tr>`,
    )
    .join("");
  return `<table class="data-table"${describedBy}><caption>${escapeHtml(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

document.getElementById("range")?.addEventListener("submit", (e) => {
  e.preventDefault();
  const days = Number(document.getElementById("days").value);
  load(days).catch((err) => {
    setError(String(err.message || err));
    const status = document.getElementById("status");
    if (status) status.textContent = "Load failed";
  });
});

document.getElementById("csv-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setError("");
  const status = document.getElementById("status");
  const fileInput = document.getElementById("csv");
  const project = document.getElementById("csv-project").value.trim();
  const file = fileInput.files?.[0];
  if (!file) {
    setError("Choose a CSV file before ingesting.", fileInput);
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    setError("CSV is larger than 50 MB.", fileInput);
    return;
  }
  const body = new FormData();
  body.append("file", file);
  if (project) body.append("project", project);
  if (status) status.textContent = "Ingesting CSV…";
  const res = await fetch("/api/ingest/csv", { method: "POST", body });
  const json = await res.json();
  if (!res.ok) {
    const projectInput = document.getElementById("csv-project");
    const focusTarget =
      /project/i.test(String(json.error ?? "")) && projectInput
        ? projectInput
        : fileInput;
    setError(json.error ?? "Ingest failed", focusTarget);
    if (status) status.textContent = "Ingest failed";
    return;
  }
  if (status) {
    status.textContent = `Ingested ${json.inserted} of ${json.fetched} rows (${json.onDemandRows} on-demand)`;
  }
  await load(Number(document.getElementById("days").value));
});

document.getElementById("session-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setError("");
  const form = e.target;
  const fd = new FormData(form);
  const action = e.submitter ? e.submitter.value : "start";
  const status = document.getElementById("status");
  const projectId = String(fd.get("projectId") || "").trim();
  if (action === "start" && !projectId) {
    setError("Project ID is required to start a session.", document.getElementById("session-project"));
    return;
  }
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      projectId,
      workItem: String(fd.get("workItem") || "").trim() || undefined,
      humanMinutes: fd.get("humanMinutes")
        ? Number(fd.get("humanMinutes"))
        : undefined,
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    const errText = String(json.error ?? "Session update failed");
    let focusTarget = document.getElementById("session-project");
    if (/minutes/i.test(errText)) {
      focusTarget = document.getElementById("session-minutes");
    }
    setError(errText, focusTarget);
    if (status) status.textContent = "Session update failed";
    return;
  }
  if (status) status.textContent = `Session ${action} saved (${json.sessionId})`;
  await load(Number(document.getElementById("days").value));
});

load(30).catch((err) => {
  setError(String(err.message || err));
  const status = document.getElementById("status");
  if (status) status.textContent = "Load failed";
});
