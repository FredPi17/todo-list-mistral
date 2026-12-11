# 📝 Todo List — Notion + Claude (MCP)

Application de todo list en HTML/CSS/JavaScript vanilla, **zéro dépendance npm**, avec :

- ✅ Tâches : ajouter / cocher / supprimer, filtres, sauvegarde automatique
- 🤖 **Serveur MCP** : connectez la todo list à Claude Desktop ou Claude Code
- 🔄 **Notion** : synchronisation des tâches vers une base Notion (proxy local)
- ✨ **Assistant IA** : Claude transforme du texte libre en tâches (clé API Anthropic)

## Lancement

```bash
node server.js
# puis ouvrir http://localhost:3000
```

> Sans serveur (`index.html` ouvert directement), l'app fonctionne en mode autonome (localStorage), mais la sync Notion et le partage avec Claude nécessitent `server.js`.

## Connexion à Claude via MCP

`mcp-server.js` est un serveur MCP (transport stdio, implémentation JSON-RPC sans dépendance) qui expose la todo list à Claude. Les tâches sont partagées via `data/tasks.json` — les changements apparaissent dans le navigateur en quelques secondes (polling).

Outils exposés : `list_tasks`, `add_task`, `complete_task`, `delete_task`.

### Claude Code

```bash
claude mcp add todo-list -- node /chemin/vers/todo-list-mistral/mcp-server.js
```

### Claude Desktop

`Claude Desktop → Settings → Developer → Edit Config` :

```json
{
  "mcpServers": {
    "todo-list": {
      "command": "node",
      "args": ["/chemin/vers/todo-list-mistral/mcp-server.js"]
    }
  }
}
```

Claude pourra alors lister vos tâches, en ajouter, les marquer terminées ou les supprimer à la demande.

## Synchronisation Notion

L'API Notion bloque les appels navigateur (CORS) : le proxy `/api/notion` de `server.js` relaie les requêtes.

1. Créez une intégration sur https://www.notion.so/profile/integrations et copiez le token (`ntn_…`)
2. Créez (ou choisissez) une base de données avec une propriété checkbox nommée **Done**
3. Partagez la base avec l'intégration : `⋯` → `Connexions` → votre intégration
4. Copiez l'ID de la base depuis son URL (32 caractères)
5. Dans l'app : `⚙️ Réglages` → token + ID de base → `Enregistrer` → bouton `🔄 Notion`

À chaque sync : les nouvelles tâches sont créées dans Notion, les existantes (titre + statut) sont mises à jour.

## Assistant IA (Claude dans l'app)

1. Créez une clé API sur https://console.anthropic.com/settings/keys
2. `⚙️ Réglages` → collez la clé → `Enregistrer`
3. `✨ Assistant IA` → décrivez vos tâches en langage naturel, Claude les structure et les ajoute

> ⚠️ Les clés (Notion, Anthropic) sont stockées uniquement dans le `localStorage` de votre navigateur. Pour un usage personnel en local uniquement — ne déployez pas telle quelle en public.

## Architecture

```
Navigateur (app.js) ────> server.js :3000 ──> data/tasks.json
                              └─ /api/notion ──> api.notion.com
Claude (client MCP) ──stdio──> mcp-server.js ──> data/tasks.json
```
