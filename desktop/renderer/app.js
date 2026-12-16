"use strict";
/* global jalon */

const view = document.getElementById("view");
const state = {
  env: null,
  dir: "",
  runtime: null,
  port: 3000,
  edition: "selfhosted",
  address: "local",
  customUrl: "",
  demo: true,
  image: "ghcr.io/maximebertrand-dev/jalon",
  tag: "latest",
  tasks: {},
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

function render(step, ...content) {
  document.querySelectorAll("#steps li").forEach((li) => {
    const order = ["welcome", "engine", "settings", "installing", "done"];
    const i = order.indexOf(li.dataset.step);
    const current = order.indexOf(step);
    li.classList.toggle("active", i === current);
    li.classList.toggle("done", current > i);
  });
  view.replaceChildren(...content.flat().filter((c) => c !== null && c !== undefined && c !== false));
  view.style.animation = "none";
  void view.offsetHeight;
  view.style.animation = "";
}

const url = () =>
  state.address === "custom"
    ? state.customUrl
    : state.address === "lan" && state.env.lan
      ? `http://${state.env.lan}:${state.port}`
      : `http://localhost:${state.port}`;

// --- Screens -------------------------------------------------------------------

function welcome() {
  render(
    "welcome",
    h(
      "div",
      { class: "hero" },
      h("img", { src: "logo.svg", alt: "" }),
      h("h1", {}, "Install Jalon"),
      h(
        "p",
        { class: "lead" },
        "Project management & ticketing for your team, running on this computer. This assistant sets everything up in about two minutes.",
      ),
    ),
    h(
      "div",
      { class: "card grid" },
      h("div", { class: "row" }, "✔ ", h("span", {}, "Your data stays on this machine")),
      h("div", { class: "row" }, "✔ ", h("span", {}, "Start, stop, update or remove it any time from this app")),
      h("div", { class: "row" }, "✔ ", h("span", {}, "Works with Docker Desktop or Podman")),
    ),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { class: "primary", onClick: checkEngine }, "Get started →"),
    ),
  );
}

async function checkEngine() {
  render("engine", h("h1", {}, "Checking your computer…"), h("p", { class: "lead" }, "Looking for Docker or Podman."));
  state.env = await jalon.env();
  if (state.env.ready) {
    state.runtime = state.env.ready;
    state.port = state.env.suggestedPort;
    state.dir = state.env.defaultDir;
    return settings();
  }
  engineScreen();
}

function engineScreen(message) {
  const { docker, podman } = state.env;
  const stopped = [docker, podman].find((r) => r.cli && !r.daemon);
  const isWin = state.env.platform === "win32";
  const busy = (btn, label) => {
    btn.disabled = true;
    btn.textContent = label;
  };
  render(
    "engine",
    h("h1", {}, "A container engine is needed"),
    h(
      "p",
      { class: "lead" },
      "Jalon runs in containers, isolated from the rest of your system. Install or start one of these, then continue.",
    ),
    message && h("div", { class: "banner error", style: "margin-bottom:16px" }, message),
    stopped
      ? h(
          "div",
          { class: "card grid" },
          h("b", {}, `${stopped.runtime === "docker" ? "Docker Desktop" : "Podman"} is installed but not running.`),
          h(
            "div",
            { class: "row" },
            stopped.runtime === "docker"
              ? h(
                  "button",
                  {
                    class: "primary",
                    onClick: async (e) => {
                      busy(e.target, "Starting Docker… (up to a minute)");
                      const r = await jalon.startEngine();
                      if (r.ok) checkEngine();
                      else engineScreen(r.error);
                    },
                  },
                  "Start Docker Desktop",
                )
              : h("span", { class: "muted" }, "Open Podman Desktop and start the Podman machine."),
            h("button", { onClick: checkEngine }, "Check again"),
          ),
        )
      : h(
          "div",
          { class: "engines" },
          [
            ["docker", "Docker Desktop", "The most common choice. Free for personal use and small businesses."],
            ["podman", "Podman Desktop", "Free and open source, runs without a background service."],
          ].map(([kind, name, text]) =>
            h(
              "div",
              { class: "card engine" },
              h("b", {}, name),
              h("span", { class: "muted small" }, text),
              h(
                "button",
                {
                  class: kind === "docker" ? "primary" : "",
                  onClick: async (e) => {
                    busy(e.target, "Installing… follow the system prompts");
                    const r = await jalon.installEngine(kind);
                    engineScreen(
                      r.ok
                        ? `${name} is installed. Launch it once (Windows may ask to restart for WSL), then click “Check again”.`
                        : r.error,
                    );
                  },
                },
                isWin ? `Install ${name}` : `Install ${name}`,
              ),
            ),
          ),
        ),
    h("div", { class: "row end", style: "margin-top:24px" }, h("button", { onClick: checkEngine }, "Check again")),
  );
}

function settings(error) {
  const portInput = h("input", { type: "number", min: "1", max: "65535", value: state.port, id: "port" });
  const portHint = h("small", {}, "Suggested: a free port was picked for you.");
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

  const addressSelect = h("select", { id: "address" });
  const custom = h("input", {
    type: "text",
    placeholder: "https://projects.example.com",
    value: state.customUrl,
    style: state.address === "custom" ? "" : "display:none",
  });
  function refreshAddress() {
    addressSelect.replaceChildren(
      h("option", { value: "local", selected: state.address === "local" }, `http://localhost:${state.port} — this computer only`),
      state.env.lan &&
        h(
          "option",
          { value: "lan", selected: state.address === "lan" },
          `http://${state.env.lan}:${state.port} — people on your network`,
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

  render(
    "settings",
    h("h1", {}, "Settings"),
    h("p", { class: "lead" }, "Defaults work for most people — just click Install."),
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
        "label",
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
    ),
    h(
      "div",
      { class: "row", style: "margin-top:28px" },
      h("span", { class: "muted small" }, `Engine: ${state.runtime}`),
      h("div", { class: "spacer" }),
      h("button", { class: "primary", onClick: () => doInstall(false) }, "Install"),
    ),
  );
}

const TASKS = [
  ["image", "Download Jalon"],
  ["files", "Prepare configuration"],
  ["start", "Start database and application"],
  ["ready", "Wait for Jalon to be ready"],
  ["demo", "Add demo data"],
];

function installing() {
  const list = TASKS.filter(([id]) => id !== "demo" || state.demo).map(([id, label]) => {
    const t = state.tasks[id] ?? { status: "pending" };
    return h("li", { class: t.status }, h("span", { class: "icon" }), h("div", {}, label, t.detail && h("small", {}, t.detail)));
  });
  render(
    "installing",
    h("h1", {}, "Installing Jalon"),
    h("p", { class: "lead" }, "This usually takes one to two minutes the first time."),
    h("div", { class: "card" }, h("ul", { class: "tasks" }, list)),
  );
}

jalon.onProgress((e) => {
  state.tasks[e.step] = e;
  if (document.querySelector(".tasks")) installing();
});

async function doInstall(resetData) {
  if (state.address === "custom" && !/^https?:\/\/.+/.test(state.customUrl))
    return settings("Enter a full address starting with http:// or https://");
  state.tasks = {};
  installing();
  const r = await jalon.install({
    dir: state.dir,
    runtime: state.runtime,
    port: state.port,
    url: url(),
    edition: state.edition,
    demo: state.demo,
    image: state.image,
    tag: state.tag,
    resetData,
  });
  if (r.ok) {
    state.resultUrl = r.url;
    return done();
  }
  if (r.code === "data-conflict") return conflict();
  if (r.code === "auth") return login();
  if (r.code === "port") return settings(r.error);
  failed(r.error);
}

function conflict() {
  render(
    "settings",
    h("h1", {}, "Previous data found"),
    h(
      "p",
      { class: "lead" },
      "A Jalon database from an earlier installation exists on this computer, but its configuration file is gone, so it cannot be reused.",
    ),
    h("div", { class: "banner warn" }, "Starting fresh permanently deletes the old projects and tickets."),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => settings() }, "Back"),
      h("button", { class: "primary", onClick: () => doInstall(true) }, "Delete old data and start fresh"),
    ),
  );
}

function login(error) {
  const user = h("input", { type: "text", placeholder: "GitHub username" });
  const token = h("input", { type: "password", placeholder: "Token with read:packages" });
  render(
    "installing",
    h("h1", {}, "Sign in to download Jalon"),
    h(
      "p",
      { class: "lead" },
      "The Jalon image is not public yet. Sign in to GitHub Container Registry with a personal access token (read:packages).",
    ),
    error && h("div", { class: "banner error", style: "margin-bottom:16px" }, error),
    h(
      "div",
      { class: "card grid" },
      h("label", { class: "field" }, "Username", user),
      h("label", { class: "field" }, "Token", token),
      h(
        "button",
        {
          class: "link",
          onClick: () => jalon.open("https://github.com/settings/tokens/new?scopes=read:packages&description=Jalon"),
        },
        "Create a token on GitHub →",
      ),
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
            const r = await jalon.login(state.runtime, user.value.trim(), token.value.trim());
            if (r.ok) doInstall(false);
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
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => settings() }, "Change settings"),
      h("button", { class: "primary", onClick: () => doInstall(false) }, "Try again"),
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
    ),
  );
  jalon.open(state.resultUrl);
}

async function manage(message) {
  const s = await jalon.status(state.dir);
  if (!s) return welcome();
  state.runtime = s.runtime;
  const act = async (action, label, options) => {
    render("done", h("h1", {}, `${label}…`), h("p", { class: "lead" }, "Please wait."));
    const r = await jalon.lifecycle(state.dir, action, options);
    if (action === "uninstall" && r.ok) return welcome();
    manage(r.ok ? { ok: true, text: `${label} — done.` } : { ok: false, text: r.error });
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
        h("dd", {}, s.runtime),
        h("dt", {}, "Folder"),
        h("dd", {}, h("button", { class: "link", onClick: () => jalon.openFolder(s.dir) }, s.dir)),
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
      h(
        "button",
        {
          onClick: async () => {
            logsBox.replaceChildren(h("pre", { class: "logs" }, (await jalon.logs(state.dir)) || "No logs yet."));
          },
        },
        "Show logs",
      ),
      h("div", { class: "spacer" }),
      h("button", { class: "danger", onClick: () => uninstallScreen() }, "Uninstall"),
    ),
    h("div", { style: "margin-top:14px" }, logsBox),
  );
}

function uninstallScreen() {
  const keep = h("input", { type: "checkbox", checked: true });
  render(
    "done",
    h("h1", {}, "Uninstall Jalon"),
    h("p", { class: "lead" }, "Containers and configuration will be removed from this computer."),
    h("label", { class: "check" }, keep, h("span", {}, "Keep projects and tickets for a later reinstall")),
    h(
      "div",
      { class: "row end", style: "margin-top:24px" },
      h("button", { onClick: () => manage() }, "Cancel"),
      h(
        "button",
        {
          class: "primary",
          onClick: async () => {
            render("done", h("h1", {}, "Removing Jalon…"));
            await jalon.lifecycle(state.dir, "uninstall", { keepData: keep.checked });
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
  if (await jalon.status(state.dir)) return manage();
  welcome();
})();
