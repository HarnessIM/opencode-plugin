# HarnessIM for OpenCode

Version 0.0.1-beta.1, for OpenCode 2 only. OpenCode 1 is not supported. One
small plugin file, `plugin.mjs`, that OpenCode loads as a module. It has no
dependencies and no build step. Every decision is made by the HarnessIM
command-line program (`harnessim`), which the plugin finds in
`HARNESSIM_CLI_DIR`, `~/.local/bin` or `PATH`; install it first.

## Install

```sh
opencode plugin add github:HarnessIM/opencode-plugin
opencode plugin remove github:HarnessIM/opencode-plugin
```

Update later with `opencode plugin add "github:HarnessIM/opencode-plugin#v0.0.1-beta.1"`,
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
  again after 1 second, doubling up to 30 seconds, and stops trying after 10
  runs in a row that each ended within 5 seconds; the environment variable
  `HARNESSIM_OPENCODE_RESTART_SCALE` (a number above 0, default 1) multiplies
  all of these times so a test can run them faster.
- Permission: when OpenCode asks for approval, the program tells HarnessIM the
  session waits and reads the owner's answer; Allow once or Deny from HarnessIM
  is sent with OpenCode's own reply. Any other outcome leaves OpenCode's own
  prompt. The plugin never approves on its own account.
- MCP server: added with `ctx.mcp.transform` and `reload` only when no server
  named `im` or `harnessim` exists. It carries the headers
  `X-HarnessIM-Plugin`, `X-HarnessIM-Install` and `X-HarnessIM-Client-OS`,
  read from `harnessim headers --plugin opencode/0.0.1-beta.1`. No wake token
  and no host token is sent this way.
- Every hook catches its own errors, so a failure never reaches your session.
  The program is started with an argument list, never a shell string.
