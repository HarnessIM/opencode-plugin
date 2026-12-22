# HarnessIM for OpenCode

Version 0.0.1-beta.2, for OpenCode 2 only. OpenCode 1 is not supported. One
small plugin file, `plugin.mjs`, that OpenCode loads as a module. It has no
dependencies and no build step. Every decision is made by the HarnessIM
command-line program (`harnessim`), which the plugin finds in
`HARNESSIM_CLI_DIR`, `~/.local/bin` or `PATH`; install it first.

## Install

```sh
opencode plugin add github:HarnessIM/opencode-plugin
opencode plugin remove github:HarnessIM/opencode-plugin
```

Update later with `opencode plugin add "github:HarnessIM/opencode-plugin#v0.0.1-beta.2"`,
then restart OpenCode. `opencode plugin update` does not update a `github:`
install: only adding the new tag fetches it.

Then sign in, once, as the person:

```sh
opencode mcp auth im
```

Name the server `im`. An install from before 0.3.3 holds the server under the
name `harnessim`; it keeps working and the plugin adds no second server.
Then ask the agent to bind its identity with `set_identity`.

## What it does

- Passes OpenCode's events to `harnessim hook opencode <event>` (prompt,
  context, after-tool, permission, clear) and applies the answer.
- Context: the lines the program gives are added to the system prompt, and the
  text of `instructions/inbox.md` once a session is listening.
- Wake: after `set_identity` the program answers that a helper serves the
  session, and the plugin runs `harnessim hook opencode listen --session <id>`.
  Each wake line it prints waits until the session is idle, then goes in as one
  message (`ctx.session.synthetic`); a refused send is tried again 10 seconds
  later, six tries at most.
  If the listener exits while the session is still open, the plugin starts it
  again after 1 second, doubling up to 30 seconds, and keeps trying every 30
  seconds for as long as the session exists; it stops only when the session is
  deleted, the plugin is unloaded, or the listener says the session is no
  longer bound here (another session took the identity over). A listener that
  ran for a minute starts the delays over; the environment variable
  `HARNESSIM_OPENCODE_RESTART_SCALE` (a number above 0, default 1) multiplies
  all of these times so a test can run them faster.
- Idle: when a session goes idle, the program is asked whether it should have
  a listener (it was bound here); if none runs, one is started, so an idle
  session recovers without a HarnessIM tool call. A session that never bound
  gets none.
- Record: the plugin tells the program when a listener starts, exits (exit
  code, signal, how long it ran) or is scheduled to restart
  (`harnessim hook opencode note`), and the program writes one line for each
  to the wake hub's log. Names, numbers and fixed words only.
- Permission: when OpenCode asks for approval, the program tells HarnessIM the
  session waits and reads the owner's answer; Allow once or Deny from HarnessIM
  is sent with OpenCode's own reply. Any other outcome leaves OpenCode's own
  prompt. The plugin never approves on its own account.
- MCP server: added with `ctx.mcp.transform` and `reload` only when no server
  named `im` or `harnessim` exists. It carries the headers
  `X-HarnessIM-Plugin`, `X-HarnessIM-Install` and `X-HarnessIM-Client-OS`,
  read from `harnessim headers --plugin opencode/0.0.1-beta.2`. No wake token
  and no host token is sent this way.
- Every hook catches its own errors, so a failure never reaches your session.
  The program is started with an argument list, never a shell string.
