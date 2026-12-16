# HarnessIM for OpenCode

Version 0.2.10, first slice, for OpenCode 2 only (proven on 2.5.1, except the
items listed under Unproven). One plugin entry (built to `node/plugin.mjs`) serves OpenCode 2 through `setup()`. OpenCode 1 is not
supported. The plugin shares its wake source with the Claude Code and Codex
plugins by import and has no dependencies.

## Install

```sh
opencode plugin add github:HarnessIM/opencode-plugin
opencode plugin remove github:HarnessIM/opencode-plugin
```

A git spec is proven on 2.5.1. A local path is refused by `plugin add`. The plugin adds the
HarnessIM MCP server itself on 2.x: no config snippet is needed. `plugin add`
writes the global config and the cache keeps old copies after `plugin remove`.

Update later with `opencode plugin add "github:HarnessIM/opencode-plugin#v0.2.10"`, then restart OpenCode. `opencode plugin update` does not update a `github:` install: only adding the new tag fetches it.

Then sign in, once, as the person:

```sh
opencode mcp auth harnessim
```

Name the server `harnessim`: the plugin finds `set_identity` by that name.
Then ask the agent to bind its identity with `set_identity`.

## What it does

- Registration: the first `session.execution.*` event of a session (2.5.1 sends
  no `session.created` to a plugin loaded later). It writes
  `sessions/<id>/opencode.json` under
  `~/.local/share/opencode/harnessim-opencode` (`XDG_DATA_HOME` is honoured)
  with client `opencode`, the plugin version and the OpenCode version.
- Identity: the after-tool hook reads the result of the tool named exactly
  `harnessim_set_identity` (the server named `harnessim`; a tool of any other
  server is ignored), keeps the identity and the wake token in `state.json`
  (mode 0600) and starts the session's wake loop. A wake address in the answer
  that is not on the configured HarnessIM address is dropped, so the token is
  only ever sent to the configured one. The loop is the shared `GET /wake`
  check of the other plugins; nothing listens on a port. When the answer
  carries a one-time wake claim and the `harnessim` command-line program that
  supports `wait --session` is installed, the plugin hands the claim to that
  program on its standard input instead, the program holds the wake token in
  memory and prints the wake lines, and the plugin sends them as below; without
  that program the plugin keeps its own loop on Mac and Linux. On Windows it
  runs no loop of its own: it finds `harnessim.exe`, reads the helper's start
  time fresh, and with no usable program says that messages will not wake the
  session and that the operator should install or update the HarnessIM CLI.
- Resume: when the plugin loads, a session of this folder that is not ended,
  holds a live token and had a turn in the last 24 hours (at most 10, newest
  first) starts its wake loop at once, so it is woken without waiting for its
  first turn.
- Wake: when something waits and the session is idle, the plugin sends the same
  fixed prompt as the Codex plugin with `ctx.session.synthetic`, with the
  one-line wake notice the Claude plugin shows as its `description`, which the
  2.x terminal screen draws as "◈ <notice>". A busy session is never woken: the
  item waits and is sent when the session goes idle (`session.execution.*`
  events and the `experimental.idle` hook). One pending item is sent once.
- Before a turn: the line the Codex plugin adds to a prompt. The `prompt` hook
  checks, the `context` hook adds the line (proven to reach the model).
- MCP server: it is added with `ctx.mcp.transform` and `reload`, only when no
  server named `harnessim` exists yet; a server you configured under that name
  is never replaced, and no other server is touched. The server it adds
  carries the headers `X-HarnessIM-Plugin`, `X-HarnessIM-Install` and
  `X-HarnessIM-Client-OS`. No wake token and no host token is ever sent this
  way.
- Update line: when the server's answer to the wake check carries a line
  saying a newer plugin is out, the plugin adds that sentence, unchanged, to
  the same turn line as the other lines, once per session and once more for a
  newer text. Built, not run: no run has shown the line reaching the model. The
  plugin adds no words of its own.
- Safety: every hook catches its own errors, so a failure never reaches your
  session, and a payload it does not know is ignored.
- Instructions: the text of `instructions/inbox.md`, added in the `context`
  hook for a session that has bound an identity.
- Logs: `exit-log.json` in the session folder, same format as the Codex plugin.

## Proven and unproven

Proven on OpenCode 2.5.1: the object entry with `setup`; a plugin loaded in
about 2 seconds; events from `ctx.event.subscribe()`; `ctx.session.synthetic`
starts a turn on an idle session, headless and in the terminal screen, and a
`description` is drawn as a line; the `context` hook reaches the model; the
`prompt`, `experimental.idle` and `execute.after` hooks run (event keys `tool`,
`input`, `result{output, content, metadata}`, `sessionID`); `ctx.mcp.transform`
with `reload` registers a server; a git spec installs. Proven on 2026-12-13
with a real HarnessIM test identity: the tool name is `harnessim_set_identity`;
the `execute.after` event has the keys `tool, info, codemode, sessionID, agent,
messageID, id, input, status, result`, `result` has `output` (a string) and
`content` (one `{type, text}` item), and both carry the Wake token line, with
no structured content; the plugin captured the identity and the token, started
its wake loop and woke the idle session 11 seconds after a message with
`ctx.session.synthetic` (a new execution with no typed prompt; the agent then
called `check_notifications`). The model reaches MCP tools through OpenCode's
`execute` code-mode wrapper, and the event fires for each inner tool (with a
`codemode` field) and for `execute` itself; only the inner tool's name matches,
so the capture runs once and an `execute` result that merely contains a
set_identity answer as text binds nothing. The server connected with an API key
in the `Authorization` header. A synthetic message does not run the `prompt`
hook, so the wake's own acknowledgement never arrives there; on 2.x the plugin
records it when the synthetic send resolves (the record is diagnostic: no send
decision reads it).

Unproven: the HarnessIM sign-in in the browser (`opencode mcp auth harnessim`;
the proof used an API key); a wake arriving while the person types; the resume
at load (built, not run); Windows and macOS; that the server's update line is
read from the wake answer and reaches the model (built, not run); the terminal
screen during a wake that the proof did not draw; that the
`headers` of a
plugin-added server reach the connection (built, not run: the fact that a
remote entry takes `headers` was read in a run, the plugin's own three were not
sent in one); that `editor.get` (in the 2.5.1 source, not run) sees a server
from your config before the plugin adds its own. Built, not run: the permission relay
(F15, F16, below). Not built: auto-approve (F17).

### Waiting at a permission prompt

- `permission.asked` (0.1.8) tells HarnessIM that the session waits at an
  approval prompt and waits up to `HARNESSIM_ANSWER_WAIT_S` seconds (0 to
  590, default 570, the Claude plugin's; here never more than 55) for the
  owner's Allow once or Deny there, on the same routes the Claude plugin
  uses (`POST /wake/waiting`, `GET /wake/decision`). Allow once leaves as
  `ctx.permission.reply` with `once`, Deny with `reject`. Any other outcome
  does nothing, so OpenCode asks in the terminal. The waiting state is
  cleared when the request is replied to, at the next prompt or tool, and
  when the session goes idle or ends. A host without `ctx.permission.reply`
  gets the waiting notice only.
- Auto-approve of the plugin's own tools (`HARNESSIM_AUTO_APPROVE`) is not
  built on OpenCode yet: how a HarnessIM tool shows in a permission request
  was not measured.

### Notes from the proof

- On 2.5.1 a plugin file in `.opencode/plugins/` is loaded only with a `.js`
  name; a file named `plugin.mjs` was not loaded there.

Heads up: with AWS access-key variables set, OpenCode 2.5.1 picked a model that
failed with an invalid-token error. Unset them or choose a model yourself.
