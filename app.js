const STORAGE_KEY = "todos";
const SETTINGS_KEY = "todo-settings";
const CLAUDE_MODEL = "claude-sonnet-4-5";

let todos = [];
let filter = "all";
let serverMode = false;

const form = document.getElementById("todo-form");
const input = document.getElementById("todo-input");
const list = document.getElementById("todo-list");
const counter = document.getElementById("counter");
const emptyMessage = document.getElementById("empty-message");
const clearDoneBtn = document.getElementById("clear-done");
const filterButtons = document.querySelectorAll(".filter");

const aiBtn = document.getElementById("ai-btn");
const aiPanel = document.getElementById("ai-panel");
const aiInput = document.getElementById("ai-input");
const aiRun = document.getElementById("ai-run");

const syncBtn = document.getElementById("sync-btn");
const settingsBtn = document.getElementById("settings-btn");
const settingsPanel = document.getElementById("settings-panel");
const settingsSave = document.getElementById("settings-save");
const setProxy = document.getElementById("set-proxy");
const setNotionToken = document.getElementById("set-notion-token");
const setNotionDb = document.getElementById("set-notion-db");
const setTitleProp = document.getElementById("set-title-prop");
const setClaudeKey = document.getElementById("set-claude-key");

function getSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
  } catch {
    return {};
  }
}

function setSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function loadLocal() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

async function load() {
  try {
    const res = await fetch("/api/tasks");
    if (res.ok) {
      serverMode = true;
      return await res.json();
    }
  } catch {}
  serverMode = false;
  return loadLocal();
}

function save() {
  if (serverMode) {
    fetch("/api/tasks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(todos),
    }).catch(() => {});
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  }
}

setInterval(async () => {
  if (!serverMode) return;
  try {
    const res = await fetch("/api/tasks");
    if (!res.ok) return;
    const remote = await res.json();
    if (JSON.stringify(remote) !== JSON.stringify(todos)) {
      todos = remote;
      render();
    }
  } catch {}
}, 4000);

function addTodo(text) {
  todos.unshift({
    id: Date.now() + Math.random().toString(16).slice(2),
    text: text.trim(),
    done: false,
  });
  save();
  render();
}

function toggleTodo(id) {
  const todo = todos.find((t) => t.id === id);
  if (todo) {
    todo.done = !todo.done;
    save();
    render();
  }
}

function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  save();
  render();
}

function clearDone() {
  todos = todos.filter((t) => !t.done);
  save();
  render();
}

function visibleTodos() {
  if (filter === "active") return todos.filter((t) => !t.done);
  if (filter === "done") return todos.filter((t) => t.done);
  return todos;
}

function render() {
  const visible = visibleTodos();

  list.innerHTML = "";
  visible.forEach((todo) => {
    const li = document.createElement("li");
    li.className = "todo" + (todo.done ? " done" : "");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = todo.done;
    checkbox.addEventListener("change", () => toggleTodo(todo.id));

    const span = document.createElement("span");
    span.textContent = todo.text;

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "delete";
    deleteBtn.textContent = "✕";
    deleteBtn.setAttribute("aria-label", "Supprimer");
    deleteBtn.addEventListener("click", () => deleteTodo(todo.id));

    li.append(checkbox, span, deleteBtn);
    list.appendChild(li);
  });

  emptyMessage.classList.toggle("hidden", visible.length > 0);

  const remaining = todos.filter((t) => !t.done).length;
  counter.textContent =
    remaining === 0 ? "Tout est fait 🎉" : `${remaining} tâche${remaining > 1 ? "s" : ""} restante${remaining > 1 ? "s" : ""}`;
}

async function runClaude() {
  const settings = getSettings();
  if (!settings.claudeKey) {
    alert("Ajoutez votre clé API Anthropic (Claude) dans ⚙️ Réglages.");
    return;
  }
  const prompt = aiInput.value.trim();
  if (!prompt) return;

  aiRun.disabled = true;
  aiRun.textContent = "⏳ Réflexion…";
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": settings.claudeKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: CLAUDE_MODEL,
        max_tokens: 1024,
        messages: [
          {
            role: "user",
            content:
              "Convertis la demande suivante en liste de tâches courtes et actionnables, en français. " +
              "Réponds UNIQUEMENT avec un tableau JSON de chaînes de caractères, sans aucun autre texte. " +
              "Demande : " + prompt,
          },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error((data.error && data.error.message) || "HTTP " + res.status);
    const text = (data.content || []).map((c) => c.text || "").join("");
    const match = text.match(/\[[\s\S]*\]/);
    if (!match) throw new Error("Réponse IA inattendue : " + text);
    const tasks = JSON.parse(match[0]);
    tasks.forEach((t) => {
      if (typeof t === "string" && t.trim()) addTodo(t);
    });
    aiInput.value = "";
    aiPanel.classList.add("hidden");
  } catch (e) {
    alert("Erreur Claude : " + e.message);
  }
  aiRun.disabled = false;
  aiRun.textContent = "Générer les tâches";
}

async function notionRequest(method, notionPath, payload) {
  const settings = getSettings();
  const proxy = (settings.proxyUrl || "http://localhost:3000").replace(/\/$/, "");
  const res = await fetch(proxy + "/api/notion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: settings.notionToken, method, path: notionPath, payload }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || data.message || "HTTP " + res.status);
  return data;
}

async function syncNotion() {
  const settings = getSettings();
  if (!settings.notionToken || !settings.notionDb) {
    alert("Configurez le token Notion et l'ID de base dans ⚙️ Réglages.");
    return;
  }
  const titleProp = settings.titleProp || "Name";

  syncBtn.disabled = true;
  const originalLabel = syncBtn.textContent;
  syncBtn.textContent = "⏳ Sync…";
  let created = 0;
  let updated = 0;
  let errors = 0;

  try {
    for (const todo of todos) {
      try {
        if (!todo.notionId) {
          const page = await notionRequest("POST", "/pages", {
            parent: { database_id: settings.notionDb },
            properties: {
              [titleProp]: { title: [{ text: { content: todo.text } }] },
              Done: { checkbox: !!todo.done },
            },
          });
          if (page && page.id) {
            todo.notionId = page.id;
            created++;
          }
        } else {
          await notionRequest("PATCH", "/pages/" + todo.notionId, {
            properties: {
              [titleProp]: { title: [{ text: { content: todo.text } }] },
              Done: { checkbox: !!todo.done },
            },
          });
          updated++;
        }
      } catch (e) {
        errors++;
        console.error("Notion :", e);
      }
    }
    save();
    alert(
      `Sync Notion terminée : ${created} créée(s), ${updated} mise(s) à jour` +
        (errors ? `, ${errors} erreur(s) (voir console)` : "")
    );
  } finally {
    syncBtn.disabled = false;
    syncBtn.textContent = originalLabel;
  }
}

function togglePanel(panel) {
  const wasHidden = panel.classList.contains("hidden");
  [aiPanel, settingsPanel].forEach((p) => p.classList.add("hidden"));
  if (wasHidden) panel.classList.remove("hidden");
}

function prefillSettings() {
  const settings = getSettings();
  setProxy.value = settings.proxyUrl || "http://localhost:3000";
  setNotionToken.value = settings.notionToken || "";
  setNotionDb.value = settings.notionDb || "";
  setTitleProp.value = settings.titleProp || "Name";
  setClaudeKey.value = settings.claudeKey || "";
}

settingsBtn.addEventListener("click", () => togglePanel(settingsPanel));
aiBtn.addEventListener("click", () => togglePanel(aiPanel));

settingsSave.addEventListener("click", () => {
  setSettings({
    proxyUrl: setProxy.value.trim(),
    notionToken: setNotionToken.value.trim(),
    notionDb: setNotionDb.value.trim(),
    titleProp: setTitleProp.value.trim() || "Name",
    claudeKey: setClaudeKey.value.trim(),
  });
  settingsPanel.classList.add("hidden");
});

aiRun.addEventListener("click", runClaude);
syncBtn.addEventListener("click", syncNotion);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (text) {
    addTodo(text);
    input.value = "";
    input.focus();
  }
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    filter = btn.dataset.filter;
    render();
  });
});

clearDoneBtn.addEventListener("click", clearDone);

(async () => {
  todos = await load();
  prefillSettings();
  render();
})();
