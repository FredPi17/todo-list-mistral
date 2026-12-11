const fs = require("fs");
const path = require("path");
const readline = require("readline");

const DATA_FILE = path.join(__dirname, "data", "tasks.json");

function readTasks() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeTasks(tasks) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(tasks, null, 2));
}

function newId() {
  return Date.now() + Math.random().toString(16).slice(2);
}

const TOOLS = [
  {
    name: "list_tasks",
    description: "Liste toutes les tâches de la todo list",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "add_task",
    description: "Ajoute une nouvelle tâche",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Texte de la tâche" },
      },
      required: ["text"],
    },
  },
  {
    name: "complete_task",
    description: "Marque une tâche comme terminée ou à faire",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Identifiant de la tâche (voir list_tasks)" },
        done: { type: "boolean", description: "true = terminée, false = à faire (inverse par défaut)" },
      },
      required: ["id"],
    },
  },
  {
    name: "delete_task",
    description: "Supprime une tâche",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Identifiant de la tâche (voir list_tasks)" },
      },
      required: ["id"],
    },
  },
];

function callTool(name, args) {
  const tasks = readTasks();
  switch (name) {
    case "list_tasks":
      return { content: [{ type: "text", text: JSON.stringify(tasks, null, 2) }] };
    case "add_task": {
      const text = String(args.text || "").trim();
      if (!text) throw new Error("Le texte de la tâche est vide");
      const task = { id: newId(), text, done: false };
      tasks.unshift(task);
      writeTasks(tasks);
      return { content: [{ type: "text", text: "Tâche ajoutée : " + task.text }] };
    }
    case "complete_task": {
      const task = tasks.find((t) => String(t.id) === String(args.id));
      if (!task) throw new Error("Tâche introuvable : " + args.id);
      task.done = args.done === undefined ? !task.done : !!args.done;
      writeTasks(tasks);
      return {
        content: [{ type: "text", text: (task.done ? "✅ Terminée : " : "↩️ À faire : ") + task.text }],
      };
    }
    case "delete_task": {
      const index = tasks.findIndex((t) => String(t.id) === String(args.id));
      if (index === -1) throw new Error("Tâche introuvable : " + args.id);
      const [removed] = tasks.splice(index, 1);
      writeTasks(tasks);
      return { content: [{ type: "text", text: "🗑️ Supprimée : " + removed.text }] };
    }
    default:
      throw new Error("Outil inconnu : " + name);
  }
}

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on("line", (line) => {
  if (!line.trim()) return;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  if (!message || message.jsonrpc !== "2.0" || message.id === undefined || message.id === null) return;

  const { method, params } = message;
  let result;
  if (method === "initialize") {
    result = {
      protocolVersion: (params && params.protocolVersion) || "2024-11-05",
      capabilities: { tools: {} },
      serverInfo: { name: "todo-list-mistral", version: "1.0.0" },
    };
  } else if (method === "tools/list") {
    result = { tools: TOOLS };
  } else if (method === "tools/call") {
    try {
      result = callTool(params.name, params.arguments || {});
    } catch (e) {
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: { content: [{ type: "text", text: "Erreur : " + e.message }], isError: true },
      });
      return;
    }
  } else if (method === "ping") {
    result = {};
  } else {
    send({
      jsonrpc: "2.0",
      id: message.id,
      error: { code: -32601, message: "Method not found: " + method },
    });
    return;
  }
  send({ jsonrpc: "2.0", id: message.id, result });
});
