"use strict";
/* global jalon */

const view = document.getElementById("view");
const state = {
  env: null,
  dir: "",
  engine: null,
  port: 3000,
  edition: "selfhosted",
  address: "local",
  customUrl: "",
  demo: true,
  image: "ghcr.io/maximebertrand-dev/jalon",
  tag: "latest",
  imageFile: null,
  mirror: "",
  resetData: false,
  plan: [],
  tasks: {},
  log: [],
  resultUrl: "",
};

// --- Tiny DOM helper (no innerHTML: every dynamic value is text) -------------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "class") el.className = v;
    // CSSOM is allowed by the CSP (style attributes are not).
    else if (k === "style") el.style.cssText = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const ORDER = ["welcome", "engine", "settings", "plan", "installing", "done"];
function render(step, ...content) {
  document.querySelectorAll("#steps li").forEach((li) => {
    const i = ORDER.indexOf(li.dataset.step);
    const current = ORDER.indexOf(step);
    li.classList.toggle("active", i === current);
    li.classList.toggle("done", current > i);
  });
  view.replaceChildren(...content.flat().filter((c) => c !== null && c !== undefined && c !== false));
  view.style.animation = "none";
  void view.offsetHeight;
  view.style.animation = "";
}

const isWin = () => state.env.platform === "win32";
const url = () =>
  state.address === "custom"
    ? state.customUrl
    : state.address === "lan" && state.env.lan
      ? `http://${state.env.lan}:${state.port}`
      : `http://localhost:${state.port}`;
const options = () => ({
  dir: state.dir,
  engine: state.engine,
  port: state.port,
  url: url(),
  lan: state.address === "lan",
  edition: state.edition,
  demo: state.demo,
  image: state.image,
  tag: state.tag,
  imageFile: state.imageFile,
  mirror: state.mirror,
  resetData: state.resetData,
});

const ENGINE_LABEL = { "jalon-wsl": "Jalon engine (WSL 2)", docker: "Docker", podman: "Podman" };

// --- Live journal ----------------------------------------------------------------
let logBox = null;
jalon.onLog((line) => {
  state.log.push(line);
  if (state.log.length > 2000) state.log.shift();
  if (logBox && logBox.isConnected) {
    logBox.append(logLine(line));
    logBox.scrollTop = logBox.scrollHeight;
  }
});
function logLine(l) {
  const prefix = { action: "▶ ", command: "$ ", output: "  ", info: "ℹ ", error: "✖ " }[l.kind] ?? "";
  return h("div", { class: `log-${l.kind}` }, `${l.at.slice(11, 19)} ${prefix}${l.text}`);
}
function journalPanel() {
  logBox = h("pre", { class: "logs live", "aria-label": "Installation journal" }, state.log.map(logLine));
  setTimeout(() => (logBox.scrollTop = logBox.scrollHeight));
  return h(
    "div",
    { class: "grid", style: "margin-top:16px" },
    h(
      "div",
      { class: "row" },
      h("b", { class: "small" }, "What is happening on your computer"),
      h("div", { class: "spacer" }),
      h("button", { class: "link small", onClick: () => jalon.openJournal() }, "Open the full journal"),
    ),
    logBox,
  );
}

// --- Screens -------------------------------------------------------------------

function welcome() {
  render(
    "welcome",
    h(
      "div",
      { class: "hero" },
      h("img", { src: "logo.svg", alt: "" }),
      h("h1", {}, "Install Jalon"),
      h("p", { class: "lead" }, "Project management & ticketing for your team, running on this computer."),
    ),
    h(
      "div",
      { class: "card grid" },
      h("div", { class: "row" }, "✔ ", h("span", {}, "You see and approve every change before it happens")),
      h("div", { class: "row" }, "✔ ", h("span", {}, "Open-source components only, no account, no telemetry")),
      h("div", { class: "row" }, "✔ ", h("span", {}, "Your data stays on this machine; one click removes everything")),
    ),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { class: "primary", onClick: engineScreen }, "Get started →"),
    ),
  );
}

async function engineScreen() {
  render(
    "engine",
    h("h1", {}, "Checking your computer…"),
    h("p", { class: "lead" }, "Looking for WSL, Docker and Podman. Nothing is changed at this step."),
  );
  state.env = await jalon.env();
  state.mirror ||= state.env.mirror;
  const env = state.env;
  const choices = [];
  if (isWin()) {
    choices.push({
      kind: "jalon-wsl",
      title: "Jalon engine",
      badge: "Recommended",
      text: env.wsl.distro
        ? "Already installed on this computer."
        : `A small Linux environment dedicated to Jalon (Alpine Linux + open-source Docker Engine) inside Windows' built-in WSL 2. Isolated from your other tools and removed completely on uninstall.${env.wsl.available ? "" : " WSL will be turned on (administrator approval, possibly a restart)."}`,
    });
  }
  if (env.docker.cli)
    choices.push({
      kind: "docker",
      title: "My Docker",
      text: env.usable.docker ? "Docker is installed and running." : "Docker is installed (it will be started).",
    });
  if (env.podman.cli)
    choices.push({
      kind: "podman",
      title: "My Podman",
      text: env.usable.podman ? "Podman is installed and running." : "Podman is installed but not running.",
    });
  state.engine ||= env.recommended ?? choices[0]?.kind ?? null;

  if (choices.length === 0) {
    return render(
      "engine",
      h("h1", {}, "A container engine is needed"),
      h("p", { class: "lead" }, "Jalon runs in containers. Install one of these open-source engines, then check again:"),
      h(
        "div",
        { class: "card grid" },
        h(
          "button",
          { class: "link", onClick: () => jalon.open("https://podman-desktop.io/downloads") },
          "Podman Desktop (open source) →",
        ),
        h(
          "button",
          { class: "link", onClick: () => jalon.open("https://docs.docker.com/engine/install/") },
          "Docker Engine (open source) →",
        ),
      ),
      h(
        "div",
        { class: "row end", style: "margin-top:24px" },
        h("button", { class: "primary", onClick: engineScreen }, "Check again"),
      ),
    );
  }

  render(
    "engine",
    h("h1", {}, "Where should Jalon run?"),
    h("p", { class: "lead" }, "Choose the container engine. You will see exactly what gets installed before anything happens."),
    h(
      "div",
      { class: "grid" },
      choices.map((c) =>
        h(
          "div",
          {
            class: `choice ${state.engine === c.kind ? "selected" : ""}`,
            role: "radio",
            tabindex: "0",
            "aria-checked": String(state.engine === c.kind),
            onClick: () => {
              state.engine = c.kind;
              engineScreen();
            },
          },
          h("b", {}, c.title, c.badge && h("span", { class: "pill" }, c.badge)),
          h("span", {}, c.text),
        ),
      ),
    ),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { class: "primary", disabled: !state.engine, onClick: () => settings() }, "Continue →"),
    ),
  );
}

function settings(error) {
  const env = state.env;
  const portInput = h("input", { type: "number", min: "1", max: "65535", value: state.port, id: "port" });
  const portHint = h("small", {}, "A free port was picked for you.");
  portInput.addEventListener("input", async () => {
    state.port = Number(portInput.value);
    const free = await jalon.portFree(state.port);
    portInput.classList.toggle("invalid", !free);
    portHint.textContent = free ? "This port is free." : "This port is already used by another program.";
    refreshAddress();
  });
  const choice = (group, value, title, text) =>
    h(
      "div",
      {
        class: `choice ${state[group] === value ? "selected" : ""}`,
        role: "radio",
        tabindex: "0",
        "aria-checked": String(state[group] === value),
        onClick: () => {
          state[group] = value;
          settings();
        },
      },
      h("b", {}, title),
      h("span", {}, text),
    );
  const addressSelect = h("select", { id: "address", "aria-label": "Address" });
  const custom = h("input", {
    type: "text",
    placeholder: "https://projects.example.com",
    value: state.customUrl,
    style: state.address === "custom" ? "" : "display:none",
  });
  function refreshAddress() {
    addressSelect.replaceChildren(
      h("option", { value: "local", selected: state.address === "local" }, `http://localhost:${state.port} — this computer only`),
      env.lan &&
        h(
          "option",
          { value: "lan", selected: state.address === "lan" },
          `http://${env.lan}:${state.port} — people on your network`,
        ),
      h("option", { value: "custom", selected: state.address === "custom" }, "Custom domain (reverse proxy)…"),
    );
  }
  refreshAddress();
  addressSelect.addEventListener("change", () => {
    state.address = addressSelect.value;
    custom.style.display = state.address === "custom" ? "" : "none";
  });
  custom.addEventListener("input", () => (state.customUrl = custom.value.trim()));
  const dirInput = h("input", { type: "text", value: state.dir, readonly: true, style: "flex:1" });
  const demo = h("input", { type: "checkbox", checked: state.demo });
  demo.addEventListener("change", () => (state.demo = demo.checked));

  // Software sources: where every component comes from (sovereignty, air-gapped networks).
  const image = h("input", { type: "text", value: state.image, style: "flex:1" });
  image.addEventListener("input", () => (state.image = image.value.trim()));
  const tag = h("input", { type: "text", value: state.tag, style: "width:110px" });
  tag.addEventListener("input", () => (state.tag = tag.value.trim()));
  const mirror = h("input", { type: "text", value: state.mirror });
  mirror.addEventListener("input", () => (state.mirror = mirror.value.trim()));

  render(
    "settings",
    h("h1", {}, "Settings"),
    h("p", { class: "lead" }, "Defaults work for most people."),
    error && h("div", { class: "banner error", style: "margin-bottom:16px" }, error),
    h(
      "div",
      { class: "grid" },
      h(
        "div",
        { class: "choices" },
        choice("edition", "selfhosted", "For my team", "You create the admin account, sign-up stays closed"),
        choice("edition", "saas", "As a public service", "Anyone can sign up, with a landing page"),
      ),
      h(
        "div",
        { class: "row", style: "align-items:start" },
        h("label", { class: "field", style: "width:150px" }, "Port", portInput, portHint),
        h("label", { class: "field", style: "flex:1" }, "Address", addressSelect, custom),
      ),
      h(
        "div",
        { class: "field" },
        "Install folder",
        h(
          "div",
          { class: "row" },
          dirInput,
          h(
            "button",
            {
              onClick: async () => {
                const picked = await jalon.pickFolder(state.dir);
                if (picked) dirInput.value = state.dir = picked;
              },
            },
            "Browse…",
          ),
        ),
      ),
      h(
        "label",
        { class: "check" },
        demo,
        h("span", {}, "Add demo projects and tickets ", h("span", { class: "muted small" }, "(sign in as demo@jalon.dev)")),
      ),
      h(
        "details",
        { class: "card" },
        h(
          "summary",
          {},
          h("b", {}, "Software sources"),
          h("span", { class: "muted small" }, " — mirrors, private registry, offline install"),
        ),
        h(
          "div",
          { class: "grid", style: "margin-top:12px" },
          h(
            "div",
            { class: "field" },
            "Jalon image",
            h("small", {}, "Point to your own registry or mirror if needed."),
            h("div", { class: "row" }, image, tag),
          ),
          h(
            "div",
            { class: "field" },
            "Offline install",
            h("small", {}, "Use an image archive (jalon-image-<version>-amd64.tar.gz from the release) instead of downloading."),
            h(
              "div",
              { class: "row" },
              h("span", { class: "muted small" }, state.imageFile ?? "None — download from the registry"),
              h("div", { class: "spacer" }),
              state.imageFile &&
                h(
                  "button",
                  {
                    onClick: () => {
                      state.imageFile = null;
                      settings();
                    },
                  },
                  "Clear",
                ),
              h(
                "button",
                {
                  onClick: async () => {
                    const f = await jalon.pickImageFile();
                    if (f) {
                      state.imageFile = f;
                      settings();
                    }
                  },
                },
                "Choose file…",
              ),
            ),
          ),
          state.engine === "jalon-wsl" &&
            h(
              "label",
              { class: "field" },
              "Alpine Linux mirror",
              h("small", {}, "Used for the Jalon engine and its packages."),
              mirror,
            ),
        ),
      ),
    ),
    h(
      "div",
      { class: "row", style: "margin-top:24px" },
      h("button", { onClick: engineScreen }, "← Back"),
      h("span", { class: "muted small" }, `Engine: ${ENGINE_LABEL[state.engine]}`),
      h("div", { class: "spacer" }),
      h("button", { class: "primary", onClick: () => planScreen() }, "Review changes →"),
    ),
  );
}

async function planScreen() {
  if (state.address === "custom" && !/^https?:\/\/.+/.test(state.customUrl))
    return settings("Enter a full address starting with http:// or https://");
  render("plan", h("h1", {}, "Preparing the list of changes…"));
  state.plan = await jalon.plan(options());
  const ack = h("input", { type: "checkbox" });
  const go = h("button", { class: "primary", disabled: true, onClick: () => doInstall() }, "Install");
  ack.addEventListener("change", () => (go.disabled = !ack.checked));
  render(
    "plan",
    h("h1", {}, "Here is what will happen"),
    h("p", { class: "lead" }, "Nothing has been changed yet. Each step is also written to a journal you can open at any time."),
    h(
      "ol",
      { class: "plan" },
      state.plan.map((a) =>
        h(
          "li",
          { class: "card" },
          h(
            "div",
            { class: "row" },
            h("b", {}, a.title),
            h("div", { class: "spacer" }),
            a.admin && h("span", { class: "pill warn" }, "Administrator approval"),
            a.restart && h("span", { class: "pill warn" }, "May restart"),
          ),
          h("span", { class: "muted small" }, a.detail),
        ),
      ),
    ),
    h("p", { class: "muted small" }, `Journal: ${state.env.journal}`),
    h("label", { class: "check", style: "margin-top:8px" }, ack, h("span", {}, "I have read the list of changes")),
    h(
      "div",
      { class: "row", style: "margin-top:20px" },
      h("button", { onClick: () => settings() }, "← Back"),
      h("div", { class: "spacer" }),
      go,
    ),
  );
}

function installing() {
  const list = state.plan.map((a) => {
    const t = state.tasks[a.id] ?? { status: "pending" };
    return h(
      "li",
      { class: t.status },
      h("span", { class: "icon" }),
      h("div", {}, a.title, t.detail && h("small", {}, t.detail)),
    );
  });
  render(
    "installing",
    h("h1", {}, "Installing Jalon"),
    h("p", { class: "lead" }, "You can follow every command below."),
    h("div", { class: "card" }, h("ul", { class: "tasks" }, list)),
    journalPanel(),
  );
}

jalon.onProgress((e) => {
  // "ready" belongs to the "start" step of the plan.
  if (e.step === "ready" && e.status === "running") return;
  const id = e.step === "ready" ? "start" : e.step;
  state.tasks[id] = e;
  if (document.querySelector(".tasks")) installing();
});

async function doInstall() {
  state.tasks = {};
  installing();
  const r = await jalon.install(options());
  state.resetData = false;
  if (r.ok && r.restartRequired) return restartScreen();
  if (r.ok) {
    state.resultUrl = r.url;
    return done();
  }
  if (r.code === "data-conflict") return conflict();
  if (r.code === "auth") return login();
  if (r.code === "port") return settings(r.error);
  failed(r.error);
}

function restartScreen() {
  render(
    "installing",
    h("h1", {}, "Restart Windows to continue"),
    h(
      "p",
      { class: "lead" },
      "WSL 2 was turned on. Windows needs a restart to finish. Open Jalon again afterwards: it will pick up where it left off.",
    ),
    journalPanel(),
  );
}

function conflict() {
  render(
    "settings",
    h("h1", {}, "Previous data found"),
    h(
      "p",
      { class: "lead" },
      "A Jalon database from an earlier installation exists, but its configuration file is gone, so it cannot be reused.",
    ),
    h("div", { class: "banner warn" }, "Starting fresh permanently deletes the old projects and tickets."),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => settings() }, "Back"),
      h(
        "button",
        {
          class: "primary",
          onClick: () => {
            state.resetData = true;
            planScreen();
          },
        },
        "Start fresh (review changes)",
      ),
    ),
  );
}

function login(error) {
  const user = h("input", { type: "text", placeholder: "Registry username" });
  const token = h("input", { type: "password", placeholder: "Token / password" });
  render(
    "installing",
    h("h1", {}, "The image registry needs a login"),
    h(
      "p",
      { class: "lead" },
      `${state.image} is not public. Sign in, use another registry in “Software sources”, or install from an offline archive.`,
    ),
    error && h("div", { class: "banner error", style: "margin-bottom:16px" }, error),
    h(
      "div",
      { class: "card grid" },
      h("label", { class: "field" }, "Username", user),
      h("label", { class: "field" }, "Token", token),
    ),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => settings() }, "Back"),
      h(
        "button",
        {
          class: "primary",
          onClick: async () => {
            const r = await jalon.login(state.engine, user.value.trim(), token.value.trim());
            if (r.ok) doInstall();
            else login(r.error);
          },
        },
        "Sign in and continue",
      ),
    ),
  );
}

function failed(error) {
  render(
    "installing",
    h("h1", {}, "Something went wrong"),
    h("div", { class: "banner error" }, error),
    journalPanel(),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => settings() }, "Change settings"),
      h("button", { class: "primary", onClick: () => doInstall() }, "Try again"),
    ),
  );
}

function done() {
  render(
    "done",
    h(
      "div",
      { class: "hero" },
      h("div", { class: "big-check" }, "✓"),
      h("h1", {}, "Jalon is ready"),
      h(
        "p",
        { class: "lead" },
        state.demo ? "Sign in with demo@jalon.dev / demo-password." : "Open Jalon to create your administrator account.",
      ),
    ),
    h(
      "div",
      { class: "row", style: "justify-content:center;gap:10px" },
      h("button", { class: "primary", onClick: () => jalon.open(state.resultUrl) }, "Open Jalon"),
      h("button", { onClick: () => manage() }, "Manage installation"),
      h("button", { onClick: () => jalon.openJournal() }, "View journal"),
    ),
  );
  jalon.open(state.resultUrl);
}

async function manage(message) {
  render("done", h("h1", {}, "Jalon"), h("p", { class: "lead" }, "Checking status…"));
  const s = await jalon.status(state.dir);
  if (!s) return welcome();
  state.engine = s.engine;
  const act = async (action, label, opts) => {
    render("done", h("h1", {}, `${label}…`), journalPanel());
    const r = await jalon.lifecycle(state.dir, action, opts);
    if (action === "uninstall" && r.ok) return welcome();
    manage(r.ok ? { ok: true, text: `${label} — done.` } : { ok: false, text: r.error });
  };
  const backup = async (e) => {
    if (e?.target) e.target.disabled = true;
    const r = await jalon.backup(state.dir);
    manage(r.ok ? { ok: true, text: `Backup saved: ${r.file}` } : { ok: false, text: r.error });
  };
  const logsBox = h("div");
  render(
    "done",
    h("h1", {}, "Jalon"),
    h("p", { class: "lead" }, "Your installation."),
    message && h("div", { class: `banner ${message.ok ? "ok" : "error"}`, style: "margin-bottom:16px" }, message.text),
    h(
      "div",
      { class: "card grid" },
      h(
        "div",
        { class: "row" },
        h("span", { class: `status-dot ${s.ready ? "up" : "down"}` }),
        h("b", {}, s.ready ? "Running" : "Stopped"),
        h("div", { class: "spacer" }),
        s.ready && h("button", { class: "primary", onClick: () => jalon.open(s.url) }, "Open Jalon"),
      ),
      h(
        "dl",
        { class: "kv" },
        h("dt", {}, "Address"),
        h("dd", {}, s.url),
        h("dt", {}, "Version"),
        h("dd", {}, `${s.image}:${s.tag}`),
        h("dt", {}, "Engine"),
        h("dd", {}, ENGINE_LABEL[s.engine] ?? s.engine),
        h("dt", {}, "Folder"),
        h("dd", {}, h("button", { class: "link", onClick: () => jalon.openFolder(s.dir) }, s.dir)),
        h("dt", {}, "Journal"),
        h("dd", {}, h("button", { class: "link", onClick: () => jalon.openJournal() }, s.journal)),
      ),
    ),
    h(
      "div",
      { class: "actions", style: "margin-top:16px" },
      s.ready
        ? h("button", { onClick: () => act("stop", "Stopping") }, "Stop")
        : h("button", { class: "primary", onClick: () => act("start", "Starting") }, "Start"),
      h("button", { onClick: () => act("restart", "Restarting") }, "Restart"),
      h("button", { onClick: () => act("update", "Updating") }, "Update"),
      h("button", { onClick: backup }, "Back up data"),
      h(
        "button",
        {
          onClick: async () =>
            logsBox.replaceChildren(h("pre", { class: "logs" }, (await jalon.logs(state.dir)) || "No logs yet.")),
        },
        "Application logs",
      ),
      h("div", { class: "spacer" }),
      h("button", { class: "danger", onClick: () => uninstallScreen(s, backup) }, "Uninstall"),
    ),
    h("div", { style: "margin-top:14px" }, logsBox),
  );
}

function uninstallScreen(s, backup) {
  const keep = h("input", { type: "checkbox", checked: true });
  const engine = h("input", { type: "checkbox", checked: false });
  const warn = h(
    "div",
    { class: "banner warn", style: "display:none" },
    "Removing the Jalon engine also deletes the database stored inside it. Back up your data first if you want to keep it.",
  );
  engine.addEventListener("change", () => {
    warn.style.display = engine.checked ? "" : "none";
    keep.disabled = engine.checked;
    if (engine.checked) keep.checked = false;
  });
  render(
    "done",
    h("h1", {}, "Uninstall Jalon"),
    h("p", { class: "lead" }, "Choose what to remove from this computer."),
    h(
      "div",
      { class: "card grid" },
      h("label", { class: "check" }, keep, h("span", {}, "Keep projects and tickets for a later reinstall")),
      s.engine === "jalon-wsl" &&
        h(
          "label",
          { class: "check" },
          engine,
          h("span", {}, "Also remove the Jalon engine (the “jalon” WSL environment, downloads and network rules)"),
        ),
      warn,
    ),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => manage() }, "Cancel"),
      h("button", { onClick: backup }, "Back up first"),
      h(
        "button",
        {
          class: "primary",
          onClick: async () => {
            render("done", h("h1", {}, "Removing Jalon…"), journalPanel());
            await jalon.lifecycle(state.dir, "uninstall", { keepData: keep.checked, removeEngine: engine.checked });
            welcome();
          },
        },
        "Uninstall",
      ),
    ),
  );
}

// --- Start ---------------------------------------------------------------------
(async () => {
  jalon.version().then((v) => (document.getElementById("version").textContent = `Jalon Setup ${v}`));
  render("welcome", h("h1", {}, "Loading…"));
  state.env = await jalon.env();
  state.dir = state.env.defaultDir;
  state.port = state.env.suggestedPort;
  state.mirror = state.env.mirror;
  if (await jalon.status(state.dir)) return manage();
  welcome();
})();
