# Experience Memory for DeepSeek Harness

**English** · [简体中文](README.md)

This local Cordis plugin connects DeepSeek Harness (DSH) to the [Experience Memory](https://github.com/iwixxx/experience-memory) Python MCP server over stdio. Tested on Windows with Node 24.22.3, DSH 0.3.0-rc.4, Python 3.11.9, and Experience Memory at `bfdaef8`.

| DSH tool | MCP tool | What it does |
| --- | --- | --- |
| `experience_search` | `search_memory` | Retrieves up to 10 results on demand (3 by default), with sources and scores. |
| `experience_submit` | `add_memory` | Optionally submits one lesson after DSH approval and returns a receipt. |

## Install the local bundle (recommended)

This community plugin starts the existing Python MCP backend. Workspaces using the same configuration share a database. The plugin has no background conversation listener. Tool descriptions encourage the agent to search when relevant, suggest useful lessons before its final reply, and respond to explicit save requests. The agent decides when to call each tool. Include the project and conditions where a lesson applies in its text. Project names provide no access control.

Run the following in PowerShell with Node 24.22.3 or a compatible version, pnpm, Python 3.11, and DSH 0.3.0-rc.4 installed. Use a fresh demo database for your first run. If you already use Experience Memory, skip environment and demo database creation. Supply absolute paths to your interpreter, repository, and database, and select the same embedding mode as the existing database.

```powershell
git clone https://github.com/iwixxx/experience-memory.git
git clone https://github.com/iwixxx/dsh-experience-memory.git
cd dsh-experience-memory
npm ci
$repo = (Resolve-Path ../experience-memory).Path
py -3.11 -m venv ../memory-venv
$python = (Resolve-Path ../memory-venv/Scripts/python.exe).Path
& $python -m pip install -r "$repo/requirements.txt"
& $python "$repo/scripts/demo.py" build-demo-db --db "$PWD/demo.db"
node configure.js --bundle $python $repo ./demo.db test --write
dsh plugin --profile web add "$PWD"
dsh web
```

Omit `--write` to expose search only. The generator creates a new configuration file and refuses to overwrite an existing one. The default location is `.dsh-experience-memory.json` in your home directory. To override it, set `DSH_EXPERIENCE_CONFIG` to the same absolute path during setup and launch. Restart after configuration changes.

Keep both repositories in place because the installation links to local source. Run `dsh plugin --profile web remove dsh-experience-memory` to remove the plugin while keeping backend data. Writes require the DSH approval service in the current turn and are denied without one-time approval.

## Try it temporarily instead

Place `dsh-experience-memory` and `experience-memory` side by side. Run these PowerShell commands from the plugin directory with Node 24.22.3 or a compatible newer version. The first dependency installation needs network access. Choose an unused demo database path.

```powershell
npm ci
$repo = (Resolve-Path ../experience-memory).Path
py -3.11 -m venv ../memory-venv
$python = (Resolve-Path ../memory-venv/Scripts/python.exe).Path
& $python -m pip install -r "$repo/requirements.txt"
& $python "$repo/scripts/demo.py" build-demo-db --db "$PWD/demo.db"
node configure.js $python $repo ./demo.db test
npx --yes @deepseek-ai/dsh@0.3.0-rc.4 web --patch ./memory.local.yml --host 127.0.0.1
```

The generator records absolute paths and refuses to overwrite existing configuration. Update the paths if you move the plugin or the Python environment. In the web UI, configure a model in Settings and choose a test workspace without private files. Try this prompt.

> Call experience_search for HTTP timeout retry deadline. Return at most one result and explain its source and recommendation.

The demo should return **Set bounded HTTP timeouts**. The `test` mode uses deterministic test vectors. The plugin starts the backend on the first tool call and closes the connection when unloaded.

## Writes and data isolation

- Search is the default. To try submissions, set `allowWrite` to `true` in a separate demo configuration and restart, or append `--write` after `test` on first setup. Review the title, body, and optional source. The plugin calls `add_memory` only when DSH returns `allowed-once`. The host controls approval policy. If a request times out after approval, check the inbox before retrying to avoid duplicates.
- The offline demo can attach a new genuine source to an existing lesson with the same title and body. Configure the Experience Memory Reconciler to process new content. A receipt confirms submission. Searchability may take longer.
- Use separate databases and configurations for strict workspace isolation. Disabling the submission tool still allows the Python service to process pending items and record searches.
- Search results enter the model context. Connect only databases you allow the model to read. Follow the backend documentation for `real` or `auto` mode and match existing vectors. The backend reads its own configuration and `.env` files. The plugin does not copy host credentials. Keep local configuration, databases, and web sign-in links private.
- The current release supports on-demand calls only. Automatic context injection, summarization, and remote sync are unavailable. DSH is in preview, so retest before upgrading.

## Verify the installation

```powershell
$env:EM_REPO = $repo
$env:EM_PYTHON = $python
npm test
```

Integration tests are skipped when the environment variables are unset. They create a temporary synthetic database, search through Cordis and the tool registry, simulate approval, submit a source through the real Python service, and search again to verify it. No paid model calls are made. Test web interactions and model tool selection separately.
