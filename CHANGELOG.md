# Changelog

## 0.1.2

- The plugin's file lock now always gives up at its deadline: when its lock folder cannot be made or cannot be read, the hook ends with the "state lock busy" error instead of waiting forever.

## 0.1.1

- Every hook of the OpenCode 1 server now ignores an empty or unknown payload instead of throwing: the `event` hook read its argument before it was guarded.

## 0.1.0

- The plugin gives the agent the server's update line (the plugin update nudge, F18) once per session, and once more for a newer text, as its own line after the wake line. The text is the server's sentence unchanged, cut to 200 characters with control characters and newlines removed as for the other notices. Built, not run.
- Initial release: a HarnessIM plugin for OpenCode 2 (OpenCode 1 is not supported), the remote MCP server snippet, the inbox instructions and the wake of an idle session. OpenCode 2 records the wake's acknowledgement when the synthetic send resolves.
- The plugin-added MCP server carries the plugin version, the install id and the OS as headers. Built, not run.
