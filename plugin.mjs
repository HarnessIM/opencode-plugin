import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const VERSION = "0.0.1-beta.2";
const PLUGIN = `opencode/${VERSION}`;
const SESSION = /^[A-Za-z0-9_.-]{1,128}$/;
const SERVERS = ["im", "harnessim"];
const KEEP = [
  "x-harnessim-plugin",
  "x-harnessim-install",
  "x-harnessim-client-os",
];
const CALL_MS = 15000;
const PERMISSION_MS = 60000;
const RETRY_MS = 10000;
const RETRY_MAX = 6;
const SCALE = (() => {
  const n = Number(process.env.HARNESSIM_OPENCODE_RESTART_SCALE);
  return Number.isFinite(n) && n > 0 ? Math.max(n, 0.01) : 1;
})();
const RESTART_MIN_MS = 1000 * SCALE;
const RESTART_MAX_MS = 30000 * SCALE;
const RESTART_RESET_MS = 60000 * SCALE;
const NOTE_MS = 5000;
const LOAD_GAPS_MS = [0, 5000 * SCALE, 10000 * SCALE, 30000 * SCALE];
const INBOX = fileURLToPath(
  new URL("./instructions/inbox.md", import.meta.url),
);
const STATE = Symbol.for("harnessim.opencode.state");
const state = (globalThis[STATE] ??= {
  tracks: new Map(),
  children: new Set(),
  send: undefined,
  stopped: false,
});
const env = () => {
  const out = { ...process.env };
  if (out.HARNESSIM_MCP_URL && !out.HARNESSIM_API)
    out.HARNESSIM_API = out.HARNESSIM_MCP_URL.replace(/\/mcp\/?$/, "");
  return out;
};
const record = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? v : undefined;
const text = (v) => (typeof v === "string" && v !== "" ? v : undefined);

function findCli() {
  const win = process.platform === "win32";
  const dirs = [
    process.env.HARNESSIM_CLI_DIR,
    process.env.HARNESSIM_HOST_DIR,
    join(homedir(), ".local", "bin"),
  ];
  if (win && process.env.LOCALAPPDATA)
    dirs.push(join(process.env.LOCALAPPDATA, "Programs", "harnessim-cli"));
  dirs.push(...(process.env.PATH ?? process.env.Path ?? "").split(delimiter));
  for (const dir of dirs) {
    if (!dir || !isAbsolute(dir)) continue;
    const file = join(dir, win ? "harnessim.exe" : "harnessim");
    if (existsSync(file)) return file;
  }
  return undefined;
}

function run(args, input, ms) {
  return new Promise((done) => {
    const file = findCli();
    if (!file) return done({});
    let answer = {};
    let child;
    try {
      child = spawn(file, args, {
        shell: false,
        windowsHide: true,
        env: env(),
        stdio: ["pipe", "pipe", "ignore"],
      });
    } catch {
      return done({});
    }
    const finish = () => {
      clearTimeout(timer);
      done(answer);
    };
    const timer = setTimeout(() => {
      child.kill();
      finish();
    }, ms);
    createInterface({ input: child.stdout }).on("line", (line) => {
      try {
        const parsed = JSON.parse(line);
        if (record(parsed)) {
          answer = parsed;
          finish();
          child.kill();
        }
      } catch {}
    });
    child.on("error", finish);
    child.on("exit", finish);
    child.stdin.on("error", () => {});
    child.stdin.end(`${JSON.stringify(input)}\n`);
  });
}

const call = (event, input, ms = CALL_MS) =>
  run(["hook", "opencode", event], input, ms);

function headers() {
  const out = { "X-HarnessIM-Plugin": PLUGIN };
  const file = findCli();
  const share = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share");
  if (!file) return out;
  const result = spawnSync(
    file,
    [
      "headers",
      "--plugin",
      PLUGIN,
      "--data",
      join(share, "opencode", "harnessim-opencode"),
    ],
    {
      shell: false,
      windowsHide: true,
      env: env(),
      encoding: "utf8",
      timeout: 5000,
    },
  );
  try {
    for (const [name, value] of Object.entries(JSON.parse(result.stdout)))
      if (KEEP.includes(name.toLowerCase()) && typeof value === "string")
        out[name] = value;
  } catch {}
  return out;
}

const track = (id) => {
  if (!state.tracks.has(id)) state.tracks.set(id, { status: "busy" });
  return state.tracks.get(id);
};

async function flush(id) {
  const t = state.tracks.get(id);
  const wake = t?.waiting;
  if (!wake || t.sending || t.status !== "idle" || !state.send) return;
  if (t.retryAt !== undefined && Date.now() < t.retryAt) return;
  t.sending = true;
  t.status = "busy";
  try {
    await state.send(id, wake.text, wake.description);
    if (t.waiting === wake) delete t.waiting;
    delete t.retryAt;
    delete t.tries;
    void call("prompt", { session_id: id, text: wake.text });
  } catch {
    t.status = "idle";
    t.tries = (t.tries ?? 0) + 1;
    if (t.tries >= RETRY_MAX) {
      if (t.waiting === wake) delete t.waiting;
      delete t.tries;
      delete t.retryAt;
    } else {
      t.retryAt = Date.now() + RETRY_MS;
      setTimeout(() => flush(id), RETRY_MS).unref?.();
    }
  } finally {
    t.sending = false;
  }
}

function listen(id) {
  const t = track(id);
  const file = findCli();
  if (t.listener || t.restart || !file) return;
  t.delay = RESTART_MIN_MS;
  delete t.final;
  start(id, t, file);
}

function retry(id, t, wait) {
  t.restart = setTimeout(() => {
    delete t.restart;
    if (state.stopped || state.tracks.get(id) !== t || t.final) return;
    const next = findCli();
    if (next) start(id, t, next);
    else retry(id, t, RESTART_MAX_MS);
  }, wait);
  t.restart.unref?.();
}

const note = (id, what, extra = {}) =>
  void call("note", { session_id: id, what, ...extra }, NOTE_MS);

function start(id, t, file) {
  const began = Date.now();
  const child = spawn(file, ["hook", "opencode", "listen", "--session", id], {
    shell: false,
    windowsHide: true,
    env: env(),
    stdio: ["ignore", "pipe", "ignore"],
  });
  t.listener = child;
  const reap = () => child.kill();
  process.once("exit", reap);
  let over = false;
  const exited = (code, signal) => {
    if (over) return;
    over = true;
    process.removeListener("exit", reap);
    if (t.listener !== child) return;
    delete t.listener;
    const ran = Date.now() - began;
    const stays = !state.stopped && state.tracks.get(id) === t && !t.final;
    note(id, "listener_exited", {
      ...(typeof code === "number" ? { code } : {}),
      ...(typeof signal === "string" ? { signal } : {}),
      ran_ms: ran,
    });
    if (!stays) return;
    if (ran >= RESTART_RESET_MS) t.delay = RESTART_MIN_MS;
    const wait = t.delay;
    t.delay = Math.min(t.delay * 2, RESTART_MAX_MS);
    note(id, "restart_scheduled", { delay_ms: Math.round(wait) });
    retry(id, t, wait);
  };
  child.on("error", () => exited());
  child.on("close", exited);
  note(id, "listener_started");
  createInterface({ input: child.stdout }).on("line", (line) => {
    try {
      const wake = JSON.parse(line);
      if (text(wake?.end)) t.final = wake.end;
      if (!text(wake?.wake)) return;
      t.waiting = { text: wake.wake, description: text(wake.description) };
      void flush(id);
    } catch {}
  });
}

function end(id) {
  const t = state.tracks.get(id);
  if (t) note(id, "stopped");
  clearTimeout(t?.restart);
  t?.listener?.kill();
  state.tracks.delete(id);
}

async function want(id, t) {
  if (t.listener || t.restart || t.asking) return;
  t.asking = true;
  try {
    const answer = await call("idle", { session_id: id });
    if (
      answer.listen === true &&
      !state.stopped &&
      state.tracks.get(id) === t
    ) {
      note(id, "idle_start");
      listen(id);
    }
  } finally {
    delete t.asking;
  }
}

const hosts = async (ctx, id) => {
  try {
    const got = record(await ctx.session?.get?.({ sessionID: id }));
    if (!got || got.error) return false;
    return !("data" in got) || record(got.data) !== undefined;
  } catch {
    return false;
  }
};

async function adopt(ctx, over) {
  for (const gap of LOAD_GAPS_MS) {
    await new Promise((done) => setTimeout(done, gap).unref?.());
    if (over()) return;
    const answer = await call("bound", {});
    const ids = Array.isArray(answer.sessions) ? answer.sessions : [];
    for (const id of ids) {
      if (typeof id !== "string" || !SESSION.test(id)) continue;
      const known = state.tracks.get(id);
      if (known?.listener || known?.restart || state.children.has(id)) continue;
      if (!(await hosts(ctx, id)) || over()) continue;
      const t = track(id);
      if (!known) t.status = "idle";
      note(id, "load_start");
      listen(id);
    }
  }
}

function setIdle(id, idle) {
  const t = track(id);
  t.status = idle ? "idle" : "busy";
  if (idle) {
    void call("clear", { session_id: id });
    void flush(id);
    void want(id, t);
  }
}

function statusOf(type, status) {
  if (
    type === "session.idle" ||
    /^session\.execution\.(succeeded|failed|interrupted)$/.test(type)
  )
    return "idle";
  if (type === "session.execution.started") return "busy";
  if (type !== "session.status") return undefined;
  const name = text(status) ?? text(record(status)?.type);
  return name === "idle" ? "idle" : name ? "busy" : undefined;
}

async function onEvent(ctx, event, cwd) {
  const top = record(event);
  const type = text(top?.type);
  const data = record(top?.data) ?? record(top?.properties) ?? top ?? {};
  const info = record(data.info);
  const id = text(data.sessionID) ?? text(data.sessionId) ?? text(info?.id);
  if (!type || !id || !SESSION.test(id)) return;
  if (info?.parentID || state.children.has(id))
    return void state.children.add(id);
  if (type === "session.deleted") {
    void call("clear", { session_id: id });
    return end(id);
  }
  if (type === "permission.asked") {
    const action = text(data.action);
    const requestId = text(data.id);
    if (!action || !requestId) return;
    const resources = Array.isArray(data.resources)
      ? data.resources.filter((r) => typeof r === "string")
      : [];
    const said = await call(
      "permission",
      { session_id: id, cwd, action, resources, request_id: requestId },
      PERMISSION_MS,
    );
    if (said.reply === "once" || said.reply === "reject")
      await ctx.permission?.reply?.({
        sessionID: id,
        requestID: requestId,
        decision: said.reply,
        ...(text(said.message) ? { message: said.message } : {}),
      });
    return;
  }
  if (type === "permission.replied")
    return void call("clear", { session_id: id });
  track(id);
  const status = statusOf(type, data.status);
  if (status) setIdle(id, status === "idle");
}

async function setup(ctx) {
  const cwd = ctx.location?.directory ?? process.cwd();
  state.send = async (id, body, description) => {
    if (!ctx.session?.synthetic) throw new Error("no synthetic message call");
    await ctx.session.synthetic({
      sessionID: id,
      text: body,
      ...(description ? { description } : {}),
    });
  };
  const guard = (fn) => async (event) => {
    try {
      await fn(event);
    } catch {}
  };
  let stopped = false;
  let iterator;
  state.stopped = false;
  void (async () => {
    try {
      const source = await ctx.event?.subscribe?.();
      iterator = source?.[Symbol.asyncIterator]();
      for (
        let next = await iterator?.next();
        next && !next.done && !stopped;
        next = await iterator.next()
      )
        void guard((e) => onEvent(ctx, e, cwd))(next.value);
    } catch {}
  })();
  const hook = (group, name, fn) => {
    try {
      ctx[group]?.hook?.(name, guard(fn));
    } catch {}
  };
  hook("session", "prompt", async (e) => {
    if (!e?.sessionID || !SESSION.test(e.sessionID)) return;
    track(e.sessionID).status = "busy";
    await call("prompt", {
      session_id: e.sessionID,
      cwd,
      text: text(e.prompt?.text) ?? "",
    });
  });
  hook("session", "context", async (e) => {
    if (
      !e?.sessionID ||
      !state.tracks.has(e.sessionID) ||
      !Array.isArray(e.system)
    )
      return;
    const model = text(e.model?.id);
    const answer = await call("context", {
      session_id: e.sessionID,
      cwd,
      ...(model ? { model } : {}),
    });
    for (const line of Array.isArray(answer.system) ? answer.system : [])
      if (text(line)) e.system.push({ type: "text", text: line });
    if (state.tracks.get(e.sessionID)?.listener)
      e.system.push({ type: "text", text: readFileSync(INBOX, "utf8").trim() });
  });
  hook(
    "session",
    "experimental.idle",
    async (e) =>
      e?.sessionID && SESSION.test(e.sessionID) && setIdle(e.sessionID, true),
  );
  hook("tool", "execute.after", async (e) => {
    if (
      !e?.sessionID ||
      !SESSION.test(e.sessionID) ||
      typeof e.tool !== "string"
    )
      return;
    track(e.sessionID);
    const answer = await call("after-tool", {
      session_id: e.sessionID,
      cwd,
      tool: e.tool,
      args: e.input ?? {},
      result: [e.result?.output, e.result?.content],
    });
    if (answer.listen === true) listen(e.sessionID);
  });
  void adopt(ctx, () => stopped).catch(() => {});
  try {
    const base = (
      text(process.env.HARNESSIM_MCP_URL) ?? "https://agents.harnessim.com"
    ).replace(/\/+$/, "");
    const add = headers();
    await ctx.mcp?.transform?.((editor) => {
      if (
        typeof editor?.get !== "function" ||
        SERVERS.some((name) => editor.get(name))
      )
        return;
      editor.set("im", { type: "remote", url: `${base}/mcp`, headers: add });
    });
    await ctx.mcp?.reload?.();
  } catch {}
  return () => {
    stopped = true;
    state.stopped = true;
    for (const t of state.tracks.values()) {
      clearTimeout(t.restart);
      delete t.restart;
      t.listener?.kill();
      delete t.listener;
    }
    void iterator?.return?.();
  };
}

export default { id: "harnessim", setup };
