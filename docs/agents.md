# Lovablood for AI agents

Your agent can do almost everything a person does in Lovablood: make an app, open or copy one, change it, see it proven, work with its data, export it, and ask to publish it or to send it to GitHub. It talks to Lovablood over [MCP](https://modelcontextprotocol.io), on your computer. No account, no key.

## Connect

The short way: tell an agent that can run commands on your computer *"Set up lovablood.dev for me"*. It reads [llms.txt](/llms.txt), which has the steps.

By hand: [install Lovablood](/developers). Then, for Claude Code:

    claude mcp add --scope user lovablood -- ~/.local/bin/lovablood mcp

For Cursor, Claude Desktop, and other clients that take JSON, use the full path with your own home folder, because these apps often don't know your shell's `PATH`:

```json
{ "mcpServers": { "lovablood": { "command": "/Users/you/.local/bin/lovablood", "args": ["mcp"] } } }
```

Where that goes:

| | The file | Afterwards |
|---|---|---|
| Cursor | `~/.cursor/mcp.json` for all your projects, or `.cursor/mcp.json` in one | The server is listed under Customize |
| Claude Desktop on a Mac | `~/Library/Application Support/Claude/claude_desktop_config.json` | Quit Claude completely and open it again |
| Claude Desktop on Linux | `~/.config/Claude/claude_desktop_config.json` | The same |

If the file has other servers, add `lovablood` beside them. More about [Cursor](#cursor) and [Claude Desktop](#claude-desktop) is below.

For Codex:

    codex mcp add lovablood -- ~/.local/bin/lovablood mcp

That writes the same as this in `~/.codex/config.toml`:

```toml
[mcp_servers.lovablood]
command = "/Users/you/.local/bin/lovablood"
args = ["mcp"]
```

More about [Codex](#codex) is below.

Built from source instead? The command is `dist/lovablood mcp`, or `scripts/docker.sh mcp` for Docker.

Restart the client if the tools don't show up. Then ask your agent: *"Make me a tip splitter with Lovablood."*

Which clients were tried, and how far, is in [What works](/docs/support).

To try yours in ten minutes and tell us, follow [this short script](https://github.com/adirbenyossef/lovablood/blob/main/docs/try-it.md).

## An app in three calls

1. `blood_guide` teaches the agent how an app is written. Blood is a new language, so it should not guess.
2. `create_app` with `{"name": "Tip splitter"}` answers with the app's id and its files.
3. `change_app` writes files and proves them in one go:

```json
{
  "app": "tip-splitter",
  "summary": "Split a bill with a tip",
  "files": [
    { "path": "app/app.blood", "content": "namespace app\n..." },
    { "path": "app/style.css", "old": "color: gray", "new": "color: #222" }
  ]
}
```

It checks types and ownership, runs the tests, presses every control on the first screen, and builds. If all of that passes, the change is a new version, and the answer has the preview link, such as `http://localhost:4600/app/tip-splitter`. It stays the same, and works while Lovablood runs. If not, the answer has the errors. The app stays at its last working version, and the files that didn't pass are kept aside, so the next `change_app` sends only the fix.

### Pictures

A logo or a photo goes into the same call as the code that shows it:

```json
{ "path": "app/pictures/logo.png", "base64": "iVBORw0KGgo..." }
```

The app then shows it at `pictures/logo.png`. It is part of the version, so going back brings the old picture back. If the change doesn't pass, the picture is kept with the other files, and the fix doesn't send it again. `{"path": "app/pictures/logo.png", "remove": true}` takes it out. A square PNG of at least 192 by 192 pixels with the name `icon.png` is the app's icon on a phone's home screen.

- PNG, JPEG, GIF and WebP. The first bytes decide what a file is, as for an upload in the studio, and the name has to fit. SVG files stay out, because they can hold scripts: draw inline SVG in the code instead.
- Only the bytes themselves. A path or a web address is never followed, so an agent can't use Lovablood to read your other files.
- The limit is 3.7 MB for one picture, and 30 pictures of 8 MB together for an app. In practice an agent writes every character of the base64 itself, which is slow and costs tokens. Make a picture smaller first, and aim for less than 20 KB. For a large photo, attach it in the studio.
- A PNG carries checksums, so one that was copied with a mistake is refused. JPEG, GIF and WebP don't, so look at the preview.

A site can have several pages with their own addresses, and descriptions for search engines and shared links. `blood_guide` shows how, under "Pages" and "Being found, and counting visits". The sitemap, `robots.txt` and the app's own `llms.txt` come by themselves. `row_pages` in `app.data()` adds a page for each row of a table that everyone may read.

### Files for Lovablood's own AI

`ask_lovablood` can take files that show what is wanted, as when you attach them in the studio:

```json
{ "app": "club", "text": "Use these opening hours", "files": [{ "name": "hours.txt", "text": "Open from seven" }] }
```

A PDF or a picture goes as `base64` instead of `text`. The limits are those of the studio: 5 files for a request, 3.7 MB each, and only PDFs, text and PNG, JPEG, GIF or WebP pictures, by what is in them. PDFs work with Claude Code and Anthropic. A path or a web address is never followed.

### An app that is already there

`open_git` takes a public `https://` address and refuses what the studio refuses: an address with a sign-in in it, one that moved, one inside a private network, a project over 50 MB, and one that isn't a Lovablood project. Only the code and pictures in `app/` come along. It waits for you: the question is on Lovablood's start screen and shows the whole address. An agent that was misled could write something of yours into an address, so allow only a project you know. Until you do, nothing is asked of that address, not even where its host is. A yes counts once and for that address. `list_apps` tells the agent what became of it, under `addresses`.

## What an agent can read

`blood_guide` has more than the guide, by topic:

- `mistakes`: [what AI models get wrong in Blood](/docs/mistakes), and what an app can't do
- `functions`: [every view and data function](/docs/reference)
- `examples`: [complete small apps](/docs/examples). Each has a topic of its own name, such as `notes`, `photos` or `by-example`. `motion` has ten small moves to copy
- `studio`: [the screens, commands and fixes](/docs/studio), to guide a person
- `language`, `ownership`, `effects`, `traps`, `testing`, `std` and `style`: from the compiler

## Without MCP

An agent that can run commands, but isn't connected yet, has the same tools as commands. Lovablood has to be running.

    lovablood use                                         # all tools
    lovablood use create_app '{"name": "Tip splitter"}'
    lovablood use change_app - < change.json              # long input from a file

The same steps wait for you. The exit code is 0 when it worked.

## Tools

| Tool | What it does |
|---|---|
| `blood_guide` | How to write an app. With a topic: one of the pages above |
| `blood_lookup` | Real signatures and docs from the installed compiler |
| `list_apps` | All apps, the AI providers that are ready, and what this computer still needs |
| `create_app` | A new blank app that already builds |
| `open_git` | Asks you to open a Lovablood project from a public git address as a new app |
| `copy_app` | A second app from the latest version of one, with its older versions, and without its conversation, data, keys and address |
| `read_app` | All files in `app/`, one file, or what a version changed |
| `change_app` | Write files and pictures, check, test, build and record, in one call |
| `app_status` | Waits for work to end, then: preview link, versions, latest events, what waits for you |
| `ask_lovablood` | Hands the work to Lovablood's own AI, on your provider and at your cost. PDFs, text files and pictures can go along |
| `stop_work` | Stops it and returns to the latest version |
| `restore_version` | Makes an old version the latest one |
| `export_app` | A `tar.gz` that builds without Lovablood: its address, and the file when Lovablood runs without Docker |
| `send_to_github` | Asks you to send every version to a private repository in your GitHub account |
| `app_data` | Tables, people and files of the preview or the published app, its daily visits, and names of secrets. Backups are only for the person |
| `publish_app` | Asks you to put the app online in your own Google Cloud |
| `unpublish_app` | Asks you to take it offline |
| `automations` | Requests that go to Lovablood's AI on a schedule: every hour, day or week, and also at a time such as every Monday at 9:00 in your time zone |

A call answers within about 45 seconds. When work takes longer, it says so, and `app_status` waits for the rest.

## What waits for you

These steps cost money, reach other people or can't be undone, so an agent can only ask for them:

- publishing, and taking an app offline
- sending an app to GitHub
- changing a published app's data
- adding an automation

The request appears as a question in that app in the studio, at <http://localhost:4600>. "Don't allow it" is already picked. One yes starts that one step once, exactly as it was asked, and an unanswered request expires after a day.

The question about GitHub names the repository and says that every version goes, also what you removed later. It warns of files that were added by hand and of a key that is written in a version, as the window does. A yes is for the versions that were there when the agent asked. If the app has a newer one by then, nothing is sent, and the agent has to ask again. You sign in to GitHub yourself, and only you can choose another repository later.

An agent never sees or sets the value of a secret or a provider's key. You type those in the studio, where you also delete a project, add connectors, connect Resend for emails, Stripe for payments and a domain, and see the Security checks. An app's emails and prices are part of its code, so an agent can write them.

This holds for an agent that has only these tools. An agent that can also run commands on your computer can do whatever you can, with or without Lovablood.

Reading a published app's data doesn't wait for you, and what is read goes to your agent's AI provider. Keep that in mind when the data is about other people.

## Codex

- Its time limits are fine as they are in 0.180.0: 30 seconds to start, and 300 for a call. Lovablood answers within about 45. If you set `tool_timeout_sec` yourself, keep it above 60. After a call that took too long, `app_status` still says how the work ended.
- Codex makes and changes apps, restores versions, and asks to publish or to send to GitHub without a question of its own. The tools that can delete or stop something, use your AI provider or open an address need your yes in Codex too. `codex exec` can't ask, so it refuses those: `app_data`, `ask_lovablood`, `stop_work`, `automations`, `unpublish_app` and `open_git`. To allow one of them anyway:

```toml
[mcp_servers.lovablood.tools.app_data]
approval_mode = "approve"
```

- Codex passes only a few variables of your shell on. `LOVABLOOD_PORT` and others go into its settings:

```toml
[mcp_servers.lovablood.env]
LOVABLOOD_PORT = "4700"
```

- It shows a model about 10,000 tokens of an answer and cuts the rest out of the middle. The guide just fits, if it is read by itself.
- Its models call tools from a script, which can read a picture from the disk and pass its bytes on. So a picture costs no tokens there, and the 20 KB above don't matter.

## Cursor

- Cursor asks before it uses a tool, unless you changed that in its settings.
- When the server doesn't start, its Output panel has a list with "MCP Logs".
- Its command line program reads the same file: `agent mcp list`, then `agent mcp list-tools lovablood`. Both work before you sign in.
- Cursor's documentation has moved to [docs.grok.com](https://docs.grok.com/build/agents-window/mcp) and calls the app Grok Build. The file is the same there.

## Claude Desktop

- **Settings > Developer > Edit Config** opens the file, and makes it if there is none. Anthropic has begun to rearrange the settings: if you don't find it there, make or open the file yourself.
- Anthropic's easier way for local servers is an [extension](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop), a `.mcpb` file that installs with one click. Lovablood has none. It could only start the program, which you have to install first anyway. The file above still works.
- Claude Desktop passes only a few variables on, such as `HOME` and `PATH`. Others go into the file, beside `args`: `"env": { "LOVABLOOD_PORT": "4700" }`.
- Its logs say why a server didn't start: `~/Library/Logs/Claude/mcp-server-lovablood.log` on a Mac, and `~/.config/Claude/logs` on Linux.
- In a chat it can't run commands on your computer, so an export is a link that you click.
- On Windows the file is `%APPDATA%\Claude\claude_desktop_config.json`. Lovablood runs only inside WSL there, and nobody has tried to connect the two.

## Good to know

- The studio opens with the agent if it isn't running, and closes with it. Set `LOVABLOOD_PORT` if port 4600 is taken.
- If Lovablood runs in Docker, Docker has to be open before the client starts the tools. They look for `docker` in `/usr/local/bin`, in `/opt/homebrew/bin` and in Docker's own folder, so a short `PATH` is no problem.
- The agent's work shows up in the studio like any other request, with its name.
- Only one piece of work runs on an app at a time.
- Agents that work on an exported app without Lovablood find what they need in its `AGENTS.md`.
- The server speaks MCP `2026-07-28` and the older handshake from `2025-11-25` back to `2024-11-05`, on standard input and output only. Web clients that need a public address can't reach it.
