# Lovablood MCP server

Lovablood has an [MCP](https://modelcontextprotocol.io) server, so that your AI agent can build web apps with it: make an app, change it, see it proven, work with its data and ask to publish it. It runs on your computer and speaks over standard input and output. It has no public address, no account and no key.

## Connect

[Install Lovablood](/developers) first. For Claude Code:

    claude mcp add --scope user lovablood -- ~/.local/bin/lovablood mcp

For Cursor, Claude Desktop and other clients that take JSON, with your own home folder in the path:

```json
{ "mcpServers": { "lovablood": { "command": "/Users/you/.local/bin/lovablood", "args": ["mcp"] } } }
```

For Codex, in `~/.codex/config.toml`:

```toml
[mcp_servers.lovablood]
command = "/Users/you/.local/bin/lovablood"
args = ["mcp"]
```

Claude Code and Codex were tested as programs, with a scripted model in place of a real one. Cursor's command line program lists the tools. Nobody has built an app with Cursor or Claude Desktop yet. [Where each one's file is](/docs/agents#connect), and [what was tested](/docs/support).

## Then ask

*"Make me a tip splitter with Lovablood."* The agent reads `blood_guide`, calls `create_app`, and sends its files to `change_app`, which checks, tests, builds and answers with a preview link.

[All tools](/docs/agents#tools) are listed with what each one does.

## What an agent can't do alone

Publishing, taking an app offline, sending it to GitHub, changing a published app's data and adding an automation wait for your yes in the studio. An agent with only these tools never sees a key or a secret. [More about that](/docs/agents#what-waits-for-you).

## A plugin and skills

The repository is also an [Agent Plugin](https://agent-plugins.org): its `plugin.json` brings this server together with [skills](https://github.com/adirbenyossef/lovablood/tree/main/skills) that teach an agent to set Lovablood up and to build with it. The plugin connects Lovablood; it doesn't install it.
