# Changelog

## 0.4.1

- A wake reaches the session: every line from the HarnessIM command line was cut to 500 characters before it was read, and a wake line is longer, so it was dropped as unreadable and the session was never woken. Lines are now read whole, and one too long to read is dropped, never cut.
- A session bound on Windows now starts its wake listener: the plugin takes the CLI's answer the moment it is read. When the bind started the computer's wake hub, the call's output stayed open and the plugin waited out its time limit, dropping the answer that told it to listen, so no message woke the session.
- The plugin log names each step of a wake (the listener starting and ending, the wake heard, waiting for the session to be idle, the message sent or refused), outcomes only and never the text, so a session that is woken but does not answer shows where it stopped.
- A message the session refused is tried again 10 seconds later by itself; before, it waited for the session's next event, which an idle session may never send.

## 0.4.0

- The plugin is a shell over the HarnessIM CLI, like the other five: every decision (the start line, the bound and lost lines, the model and plugin-update lines, the taken-over sentence held for the turn, the permission relay) is `harnessim hook opencode <event>`; the plugin passes OpenCode's events to it and applies its answer. Wakes come from `harnessim hook opencode listen`, started only after `set_identity` (nothing before it). Needs CLI 0.0.1-beta.62 or newer.

## 0.3.4

- An idle folder's unload no longer ends its sessions' wake helpers: OpenCode unloads a folder's plugin while it is idle, and the plugin used to take its helpers down with it, so a session in that folder stopped waking. The helpers now stay up and the next load finds them.

## 0.3.3

- The plugin's MCP server is named `im`, as Claude's is: the snippet names it, the plugin registers it under `im`, and `set_identity` is read from `im_set_identity`. An install that holds the server as `harnessim` keeps working with no second server and gets its headers as before (both names are read); rename `mcp.harnessim` to `mcp.im` in `opencode.json` and run `opencode mcp auth im` once to move it.

## 0.3.2

- A session another session took over stays silent after its one sentence: it no longer adds the missing-CLI sentence before its next turn.
- A permission wait cleared while its notice is still being sent is cleared once, not twice.

## 0.3.1

- A tool answer whose content refers back to itself is read as no text: it hung the plugin before.

## 0.3.0

- No layout change: the plugin already ships one JavaScript file. It stays `node/plugin.mjs`, because OpenCode loads it through the package's `exports` as a plugin module (it has no hook, headers or wait job to run), the release tooling and the published repository name that path, and a proof on OpenCode 2.5.1 showed a plugin file's name decides whether it loads. Version raised with the other plugins.

## 0.2.13

- Each OpenCode tab binds and wakes as its own identity. OpenCode already sends the tab's session id on every tool call; the server now gives each tab its own session under the window's connection, so a second tab's `set_identity` is no longer refused as already bound to the first tab's identity. The plugin's own code is unchanged: its wake helper was already keyed by OpenCode session id and ends with its tab. Toolsets a tab enables are shared across tabs. Needs the server change to be deployed; publish after it.

## 0.2.12

- The plugin redeems no wake claim, keeps no wake token and runs no loop of its own on any system: the wake runs only through the `harnessim` command-line helper (`harnessim hook wake`), which the plugin starts from the `set_identity` claim and whose lines it sends to the idle session. With no usable program the plugin says the one missing-CLI sentence, only when no helper started. A resumed session is only tracked. Publish with or after the CLI that carries (beta.48).

## 0.2.11

- The plugin no longer re-arms sessions with a saved token when OpenCode loads; a loop starts at a typed turn, or at `set_identity`; a `session.created` event only tracks the session.

## 0.2.10

- On Windows the plugin now starts the `harnessim` command-line helper for a session, as on Mac and Linux, and reads the helper's wake token from its local endpoint. It reads the helper's process start time fresh on Windows and trusts the endpoint only while that pid still has the recorded start. On Windows the plugin runs no wake loop of its own: with no program, an old one or a refusal it redeems nothing, saves no token and starts no loop, and says once, in the line it already uses for the wake state, that messages will not wake the session and that the operator should install or update the HarnessIM CLI. What turns a helper line into a turn stays. Mac and Linux keep their own loop as the fallback. Built, not run.

## 0.2.9

- On a slow connection the plugin's own fallback for starting live delivery now waits up to 20 seconds for the server's answer instead of 5. This fallback runs when the command-line helper could not start the session's wake, for example when it gave up on a slow link, and on a link where the server took 4 to 6 seconds per request it used to give up before the answer came, so the session was told that live delivery did not start. If the session was ended or taken over, or got another wake, while the plugin waited, a late answer is ignored: it saves no token and starts no loop. It still makes one attempt only: a refused or timed-out answer is never retried with the same one-time claim. The wait happens in the background, so it never holds up a tool result or a model turn, and the inline redeem on the tool path keeps its 5 seconds. Nothing else changed: the taken-over sentence, its delivery and its wording are as in 0.2.8.
- The line the model reads when you deny a permission from HarnessIM now says operator where it said person: it was `Your person denied this from HarnessIM. Do not retry it; ask them what to do instead.` and is now `Your operator denied this from HarnessIM. Do not retry it; ask them what to do instead.` Built, not run.

## 0.2.8

- A session whose identity was taken over now gets the approved sentence on its next turn, however many steps that turn takes. Before this the sentence rode only the first model request of the turn, so when the model called a tool first, the later requests of the same turn did not carry it and the model answered that it had been given no line. Now every model request of that turn carries it, and the next turn and the next idle moment end it: it is still said once per takeover, the session's helper still ends, it still does not bind again by itself, and every other line keeps its old timing. The sentence is unchanged. Each request that carried it now also writes one line named TakenOverDelivered to the plugin's waiting log (the session only, never the text, at most three per takeover), so you can check delivery in the log instead of asking the model. Built, not run.

## 0.2.7

- The plugin now also recognises the command-line program's own takeover line. When the wake helper tells the session that another session took over its identity, using the approved sentence itself, the session ends its helper and its wake loop at once and the model hears that sentence exactly once, the same as when the plugin finds the takeover itself, and it is never said twice. The approved sentence now says operator instead of person: `HarnessIM: another session now holds this identity, so live delivery here has stopped. Do not call set_identity again unless the operator asks.` The plugin still recognises the older line with the word person, from command-line programs not yet updated, and says the new sentence for it. A plain lost identity keeps its old line and its old behaviour, and a line from a session this plugin no longer tracks is dropped without a word. Built, not run.

## 0.2.6

- A session whose identity another session took over now says one approved sentence and stops. Before this the session stopped in silence: its wake helper and wake loop ended and the model was told nothing. Now the model's next call carries `HarnessIM: another session now holds this identity, so live delivery here has stopped. Do not call set_identity again unless the person asks.` once per takeover, never again after it has been told, and the session still does not start waking again by itself. The sentence is the same text on every harness. It is said however the takeover is found: a later bind of the same identity in the same folder, the server answering the old session's wake check that its identity was taken over, or the helper reporting a lost identity while a newer session holds it. A plain lost token and a helper that died with no takeover keep their sentences unchanged, and a new bind of the same identity is never blocked. One line still goes to the plugin log with the session tag only. Built, not run.

## 0.2.5

- The plugin log now names each kind of OpenCode event once per session instead of once a minute, so a long session no longer fills the log with the same names over and over; the limit of 64 names per session and 128 sessions stays, and only names are written. The log keeps its newest lines when it grows large (it always dropped the oldest half at its size limit and kept writing; this version leaves that unchanged and tests it). When a wake that the command-line helper delivered is carried by the session's next prompt instead of being sent on its own, the log now has one `WakeSend` line with the word `prompt` (or `lost_prompt`), with no wake text, where before it had none. Built, not run.

## 0.2.4

- When every terminal window of OpenCode is closed but its background service keeps running, the plugin now stops the wake helpers and wake loops of that service's sessions, quietly: the model is told nothing and no sentence is added anywhere. Before this, a session whose terminal was gone kept waking and answering where nobody could see it, because OpenCode sends no signal when a terminal closes. The plugin now looks at the computer's running programs every 15 seconds (the `ps` command on macOS and Linux, a PowerShell query on Windows), counts the OpenCode programs that are not the background service, and acts only after it has seen at least one terminal and then finds none on two checks in a row, about 30 seconds. A background service that never had a terminal (started by another program or a web page) is never ended. If the list of programs cannot be read, nothing is ended. One line in the plugin log (`ClientsGone`, with a count of sessions and nothing else) records the event, and the check starts over when a terminal appears again. The check is coarse: it counts terminals, not sessions, so a closed window's session keeps waking for as long as any other OpenCode terminal of the same user is open. Built, not run.

## 0.2.3

- The plugin log now records which events OpenCode sends. For each session the name of an event is written the first time it arrives and then at most once a minute, with a short session tag and no event content, so the log shows exactly what OpenCode sends when a terminal is closed. Nothing else changes: OpenCode offers no event or call that says a terminal was closed, so a session whose terminal is gone still keeps its wake helper until the OpenCode process ends. Built, not run.

## 0.2.2

- A session OpenCode closes now ends its wake helper and its wake loop, and a later close event for it changes nothing. A session whose identity another session took over stops quietly: its helper and loop end, one line goes to the plugin log with no claim or token, and the model is told nothing, so it no longer binds the same identity again and takes the wake from the newer session. A new bind of the same identity from another session always goes through. This holds for sessions of one OpenCode process and folder, and when the server answers the old session's wake check that its identity was taken over. A helper that reports a lost identity is held back for a few seconds, so a bind that is about to arrive can be seen first. Every other lost wake keeps its sentence unchanged. Built, not run.

## 0.2.1

- A CLI helper that could not start, or that dies later, is no longer silent. When the helper exits without ever having printed a line and the plugin's own redeem of the claim fails too (the claim is spent), the next model call carries one line: `HarnessIM: live delivery did not start: the wake claim was refused (used, late or not issued). Call set_identity again.` When the helper exits after it printed a line, the next model call carries `HarnessIM: live delivery is off in this session. Call set_identity again to turn it on.` Both sentences are the command-line program's own sentences, once per bind or death, through the same owed-notice path as the helper's down and back lines. The plugin's own redeem fallback is unchanged and never retries a spent claim. The README names the update line for a `github:` install: `opencode plugin add "github:HarnessIM/opencode-plugin#v0.2.1"` (`opencode plugin update` does not update it). Built, not run.

## 0.2.0

- The plugin starts the command-line program's per-session wake helper when `set_identity` hands back a wake claim: `harnessim wait --session opencode:<session id> --owner-pid <this process>`, started without a shell, with the claim written to its standard input and nothing in its arguments or environment. The helper redeems the claim, holds the wake token in memory only and prints one line per wake, which the plugin sends to the idle session exactly as its own loop does. A second `set_identity` stops the helper and starts a new one with the fresh claim; the helper is stopped when the session ends or the plugin stops, and it also ends by itself when OpenCode is gone. When the program is not installed, does not know `--session`, or refuses the claim, the plugin redeems the claim itself and keeps its own wake loop as before. A session whose token is held by the helper keeps no token in `state.json`; for that session the permission relay (the waiting notice, the answer reads and the clear) and the next-prompt `GET /wake` check ask the helper's own loopback endpoint (`<data folder>/wake-sessions/<hash of opencode:<id>>/endpoint.json`, the CLI's data folder, `HARNESSIM_HOME` honoured) for the token at the moment they need it. The endpoint file is trusted only when it is owner-only and its process still has the start time written in it, the plugin connects to `127.0.0.1` only, with a 2 second limit, and the token is held in memory for the one call and never logged or written; any failure leaves the session as it was (no relay, no check). Needs a command-line program that knows `wait --session`. On Windows the plugin keeps its own wake loop until the CLI helper can serve the token there. Built, not run.

## 0.1.13

- Two OpenCode processes in one folder no longer take over each other's sessions. Each session's `opencode.json` now records the OpenCode process that holds it (pid and process start time), and the start-up resume adopts only a session whose recorded process is gone: a recycled pid (another start time) counts as gone, a process still running never loses a session, and a session with a dead owner is taken by exactly one new process (the claim is made under the session lock). Before this the second process started wake loops for the first one's sessions, claimed its wake token and flipped its identity. At start the plugin also removes session folders untouched for 7 days (the Claude Code plugin's rule), never one a running process holds. Built, not run.

## 0.1.12

- The README names the update command: `opencode plugin update`.

## 0.1.11

- The permission relay now sends HarnessIM an id it accepts: OpenCode's `per_...` ids are sent with every character outside letters, digits and `-` turned into `-` (an id that still does not fit 8 to 64 characters becomes `per-` and a short hash of the real id), for the waiting post and the answer read. OpenCode still gets its own id for `ctx.permission.reply` and for the `permission.replied` match. Before this the server refused the post, so no Question reached the owner. The plugin log (`waiting.log`, event `PermissionRelay`) now has one line per outcome: `act=posted`, `act=refused http=<status>` or `act=refused error`, `act=replied allow_once`, `act=replied deny`, `act=reply_failed`, `act=gone`, `act=ended`, `act=max_wait`, never an id or a command. Built, not run.

## 0.1.10

- A `set_identity` that hands back no wake claim or token no longer deletes a live wake token the session already holds for the same identity: the token is kept, the ended mark is cleared and the wake loop is started again (`SetIdentity rearmed` in the plugin log). A dead token, or a different identity, is dropped as before. A claim that could not be traded is logged as `rearmed:claim_failed` or `no_wake:claim_failed`. Built, not run.

## 0.1.9

- The idle wake is the waiting summary and the read hint the other HarnessIM plugins use.

## 0.1.8

- OpenCode 2 sessions now tell HarnessIM when OpenCode waits at a permission prompt (`permission.asked` on the plugin's event stream, `POST /wake/waiting`), cleared when the request is replied to, at the next prompt or tool, and when the session goes idle or ends. The owner's Allow once or Deny in HarnessIM is read for up to `HARNESSIM_ANSWER_WAIT_S` seconds, never more than 55, and leaves as `ctx.permission.reply` (`once` or `reject`); with no answer OpenCode's own prompt stays. A host without `ctx.permission.reply` gets the waiting notice only. Auto-approve of HarnessIM's own tools is not built. Built, not run.

## 0.1.7

- Notices use the same words as the other HarnessIM plugins: the identity bind, the missing and refused wake token, and the two-servers warning.

## 0.1.6

- `set_identity` now answers with a one-time wake claim instead of the wake token, and the plugin trades the claim for the token with one request, so the token never reaches the model or a transcript.

## 0.1.4

- On OpenCode 2 the first turn of a session carries the Claude plugin's session-start sentences, unchanged: while no wake token is on record, `HarnessIM plugin: live notifications start once this session calls set_identity...` and, when the project names one, `This project's identity is <name>.` (from `.claude/harnessim.json`, else `HARNESSIM_IDENTITY`, through Claude's `findProjectFile`, `resolveIdentity` and `describeIdentity`); once a token is on record, `HarnessIM: watching for <identity>. <WAKE_ONLY>`. Said once per session. Built, not run.
- The model name of the turn (the `context` event's `model.id`) reaches Claude's `modelNotice` sentence (`Pass model: "<name>" when you call set_identity...`), once per session and again when the model changes. Built, not run.

## 0.1.3

- Live delivery that has failed five checks in a row, or for three minutes, is said to the agent once with Claude Code's own sentence, and said once more when it is back (Claude's `downNotice` and `BACK_NOTICE`, unchanged), as lines before the next turn. The retry record `live_status` reads is kept. Built, not run.
- The plugin writes Claude Code's `waiting.log` in its data folder (same file, line fields and size cap): one line per prompt hook, per `set_identity`, per wake send and per change of the wake check's outcome, with no token, prompt or message text. `HARNESSIM_DEBUG=prompts` also writes Claude's `prompts-debug.log` prompt trace. Built, not run.

## 0.1.2

- The plugin's file lock now always gives up at its deadline: when its lock folder cannot be made or cannot be read, the hook ends with the "state lock busy" error instead of waiting forever.

## 0.1.1

- Every hook of the OpenCode 1 server now ignores an empty or unknown payload instead of throwing: the `event` hook read its argument before it was guarded.

## 0.1.0

- The plugin gives the agent the server's update line (the plugin update nudge, F18) once per session, and once more for a newer text, as its own line after the wake line. The text is the server's sentence unchanged, cut to 200 characters with control characters and newlines removed as for the other notices. Built, not run.
- Initial release: a HarnessIM plugin for OpenCode 2 (OpenCode 1 is not supported), the remote MCP server snippet, the inbox instructions and the wake of an idle session. OpenCode 2 records the wake's acknowledgement when the synthetic send resolves.
- The plugin-added MCP server carries the plugin version, the install id and the OS as headers. Built, not run.
