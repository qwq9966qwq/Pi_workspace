#!/usr/bin/env node
/**
 * Interactive vertical launcher menu for Pi_workspace (`pi-ws`).
 * - Shows workspace folders (Daily, Root, projects/*), creation actions (+ Project, + Clone),
 *   and recent Pi sessions with arrow-key navigation and live keyword filtering.
 * - Supports Ctrl+N to start a named new session (`pi --name <name>`) with full UTF-8 support.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WS_ROOT = path.resolve(__dirname, "..");
const DAILY_DIR = path.join(WS_ROOT, "Daily");
const PROJECTS_DIR = path.join(WS_ROOT, "projects");
const TEMPLATE_DIR = path.join(PROJECTS_DIR, "_template");
const AGENT_DIR = process.env.PI_CODING_AGENT_DIR || "D:\\Pi\\agent";
const SESSIONS_ROOT = path.join(AGENT_DIR, "sessions");
const PI_PKG_ROOT = "D:\\Pi\\npm\\node_modules\\@earendil-works\\pi-coding-agent";
const SESSION_MANAGER_PATH = path.join(PI_PKG_ROOT, "dist", "core", "session-manager.js");
const PI_CLI_JS = path.join(PI_PKG_ROOT, "dist", "bundle", "cli.js");

const MAX_RECENT_SESSIONS = 25;
const INVALID_NAME_RE = /[\\/:*?"<>|]/;

// ANSI styling helpers
const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  gray: "\x1b[90m",
  bgSelect: "\x1b[48;5;238m",
  fgBright: "\x1b[97m",
  altEnter: "\x1b[?1049h",
  altExit: "\x1b[?1049l",
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  clearHome: "\x1b[2J\x1b[H",
};

function parseCliArgs(argv) {
  let outFile = null;
  let dumpJson = false;
  let launch = false;
  let query = "";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" && i + 1 < argv.length) {
      outFile = argv[++i];
    } else if (arg === "--dump-json") {
      dumpJson = true;
    } else if (arg === "--launch") {
      launch = true;
    } else if (arg === "--query" && i + 1 < argv.length) {
      query = argv[++i];
    }
  }
  return { outFile, dumpJson, launch, query };
}

function charDisplayWidth(codePoint) {
  if (
    (codePoint >= 0x1100 && codePoint <= 0x115f) ||
    (codePoint >= 0x2e80 && codePoint <= 0xa4cf) ||
    (codePoint >= 0xac00 && codePoint <= 0xd7a3) ||
    (codePoint >= 0xf900 && codePoint <= 0xfaff) ||
    (codePoint >= 0xfe10 && codePoint <= 0xfe6f) ||
    (codePoint >= 0xff00 && codePoint <= 0xff60) ||
    (codePoint >= 0xffe0 && codePoint <= 0xffe6) ||
    (codePoint >= 0x1f300 && codePoint <= 0x1faff)
  ) {
    return 2;
  }
  return 1;
}

function displayWidth(str) {
  let w = 0;
  for (const ch of str) {
    w += charDisplayWidth(ch.codePointAt(0));
  }
  return w;
}

function truncateWidth(str, maxWidth) {
  if (maxWidth <= 0) return "";
  const clean = str.replace(/[\r\n\t]+/g, " ").trim();
  if (displayWidth(clean) <= maxWidth) return clean;
  if (maxWidth <= 1) return "…";
  let out = "";
  let w = 0;
  for (const ch of clean) {
    const cw = charDisplayWidth(ch.codePointAt(0));
    if (w + cw > maxWidth - 1) break;
    out += ch;
    w += cw;
  }
  return out + "…";
}

function padRightWidth(str, targetWidth) {
  const truncated = truncateWidth(str, targetWidth);
  const w = displayWidth(truncated);
  return truncated + " ".repeat(Math.max(0, targetWidth - w));
}

function formatTime(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "unknown";
  const now = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  if (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  ) {
    return `今天 ${hh}:${min}`;
  }
  return `${mm}-${dd} ${hh}:${min}`;
}

function classifyCwd(cwd) {
  if (!cwd) return { tag: "Other", color: ANSI.gray };
  const norm = path.resolve(cwd).toLowerCase();
  const normRoot = path.resolve(WS_ROOT).toLowerCase();
  const normDaily = path.resolve(DAILY_DIR).toLowerCase();
  const normProjects = path.resolve(PROJECTS_DIR).toLowerCase();

  if (norm === normDaily || norm.startsWith(normDaily + path.sep)) {
    return { tag: "Daily", color: ANSI.green };
  }
  if (norm === normRoot) {
    return { tag: "Root", color: ANSI.cyan };
  }
  if (norm.startsWith(normProjects + path.sep)) {
    const rel = path.relative(PROJECTS_DIR, cwd);
    const projName = rel.split(path.sep)[0] || "project";
    return { tag: `Proj:${projName}`, color: ANSI.yellow };
  }
  const base = path.basename(cwd) || cwd;
  return { tag: `Ext:${base}`, color: ANSI.magenta };
}

function deriveRepoName(gitUrl) {
  const cleaned = gitUrl.trim().replace(/[\\/]+$/, "");
  const parts = cleaned.split(/[/:]/).filter(Boolean);
  let last = parts[parts.length - 1] || "";
  if (last.toLowerCase().endsWith(".git")) {
    last = last.slice(0, -4);
  }
  return last;
}

function validateProjectName(name) {
  const trimmed = name.trim();
  if (!trimmed) return "项目名不能为空";
  if (trimmed === "." || trimmed === ".." || trimmed.toLowerCase() === "_template") {
    return `"${trimmed}" 是保留名称，请换一个`;
  }
  if (INVALID_NAME_RE.test(trimmed)) {
    return "项目名不能包含 \\ / : * ? \" < > | 等非法字符";
  }
  return null;
}

function collectWorkspaceItems() {
  const items = [
    {
      kind: "workspace",
      group: "folders",
      tag: "Daily",
      tagColor: ANSI.green,
      title: "Daily 日常会话区",
      meta: "Enter 新会话 · Ctrl+N 命名",
      subtitle: DAILY_DIR,
      targetDir: DAILY_DIR,
      sessionPath: "",
      searchText: `daily 日常 新建 会话 ${DAILY_DIR}`.toLowerCase(),
    },
    {
      kind: "workspace",
      group: "folders",
      tag: "Root",
      tagColor: ANSI.cyan,
      title: "Pi_workspace 总控与基建",
      meta: "Enter 新会话 · Ctrl+N 命名",
      subtitle: WS_ROOT,
      targetDir: WS_ROOT,
      sessionPath: "",
      searchText: `root pi_workspace 总控 基建 ${WS_ROOT}`.toLowerCase(),
    },
  ];

  if (fs.existsSync(PROJECTS_DIR)) {
    const entries = fs
      .readdirSync(PROJECTS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name.toLowerCase() !== "_template")
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

    for (const entry of entries) {
      const projDir = path.join(PROJECTS_DIR, entry.name);
      const isGit = fs.existsSync(path.join(projDir, ".git"));
      const hasVenv = fs.existsSync(path.join(projDir, ".venv"));
      const badges = [isGit ? "git" : null, hasVenv ? ".venv" : null].filter(Boolean).join(" · ");
      items.push({
        kind: "workspace",
        group: "folders",
        tag: "Project",
        tagColor: ANSI.yellow,
        title: entry.name + (badges ? ` (${badges})` : ""),
        meta: "Enter 新会话 · Ctrl+N 命名",
        subtitle: projDir,
        targetDir: projDir,
        sessionPath: "",
        searchText: `project 项目 ${entry.name} ${badges} ${projDir}`.toLowerCase(),
      });
    }
  }

  // Creation actions always visible in the Workspace / New section
  items.push(
    {
      kind: "action_new_project",
      group: "folders",
      tag: "+ Project",
      tagColor: ANSI.green,
      title: "新建独立项目到 projects\\...",
      meta: "按模板创建并启动新会话",
      subtitle: PROJECTS_DIR,
      targetDir: PROJECTS_DIR,
      sessionPath: "",
      searchText: "new project 新建 项目 文件夹 create projects".toLowerCase(),
    },
    {
      kind: "action_clone_repo",
      group: "folders",
      tag: "+ Clone",
      tagColor: ANSI.magenta,
      title: "克隆 Git 仓库到 projects\\...",
      meta: "走本地代理 git clone 并启动",
      subtitle: PROJECTS_DIR,
      targetDir: PROJECTS_DIR,
      sessionPath: "",
      searchText: "clone git repo 克隆 仓库 projects".toLowerCase(),
    },
  );

  return items;
}

async function loadSessionsFallback() {
  if (!fs.existsSync(SESSIONS_ROOT)) return [];
  const files = [];
  for (const dirEntry of fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true })) {
    if (!dirEntry.isDirectory()) continue;
    const subDir = path.join(SESSIONS_ROOT, dirEntry.name);
    for (const fileEntry of fs.readdirSync(subDir, { withFileTypes: true })) {
      if (!fileEntry.isFile() || !fileEntry.name.endsWith(".jsonl")) continue;
      const fullPath = path.join(subDir, fileEntry.name);
      const stat = fs.statSync(fullPath);
      files.push({ fullPath, mtime: stat.mtime });
    }
  }
  files.sort((a, b) => b.mtime.getTime() - a.mtime.getTime());

  const sessions = [];
  for (const f of files.slice(0, MAX_RECENT_SESSIONS)) {
    try {
      const lines = fs.readFileSync(f.fullPath, "utf8").split(/\r?\n/).filter(Boolean);
      if (lines.length === 0) continue;
      const header = JSON.parse(lines[0]);
      if (header.type !== "session") continue;
      let name = undefined;
      let firstMessage = "";
      let messageCount = 0;
      for (let i = 1; i < lines.length; i++) {
        const e = JSON.parse(lines[i]);
        if (e.type === "session_info" && e.name) {
          name = e.name;
        } else if (e.type === "message") {
          messageCount++;
          if (!firstMessage && e.message?.role === "user") {
            const c = e.message.content;
            firstMessage =
              typeof c === "string"
                ? c
                : Array.isArray(c)
                  ? c.map((b) => (b && typeof b.text === "string" ? b.text : "")).join(" ")
                  : "";
          }
        }
      }
      sessions.push({
        id: header.id,
        name,
        cwd: header.cwd || WS_ROOT,
        messageCount,
        modified: f.mtime,
        firstMessage,
        path: f.fullPath,
      });
    } catch {
      // Ignore corrupted session files
    }
  }
  return sessions;
}

async function collectSessionItems() {
  let rawSessions = [];
  try {
    if (fs.existsSync(SESSION_MANAGER_PATH)) {
      const mod = await import(pathToFileURL(SESSION_MANAGER_PATH).href);
      rawSessions = await mod.SessionManager.listAll();
    } else {
      rawSessions = await loadSessionsFallback();
    }
  } catch {
    rawSessions = await loadSessionsFallback();
  }

  return rawSessions.slice(0, MAX_RECENT_SESSIONS).map((s) => {
    const cls = classifyCwd(s.cwd);
    const label = (s.name && s.name.trim()) || (s.firstMessage && s.firstMessage.trim()) || s.id;
    const meta = `${formatTime(s.modified)} · ${s.messageCount ?? 0} msgs`;
    const targetDir = s.cwd && fs.existsSync(s.cwd) ? s.cwd : WS_ROOT;
    return {
      kind: "session",
      group: "sessions",
      tag: cls.tag,
      tagColor: cls.color,
      title: label,
      meta,
      subtitle: s.cwd || WS_ROOT,
      targetDir,
      sessionPath: s.path,
      sessionId: s.id,
      searchText: `${cls.tag} ${label} ${s.cwd || ""} ${s.id || ""}`.toLowerCase(),
    };
  });
}

function buildRows(folders, sessions, query) {
  const q = query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const matches = (item) => tokens.every((t) => item.searchText.includes(t));

  const matchedFolders = folders.filter(matches);
  const matchedSessions = sessions.filter(matches);

  const rows = [];
  if (matchedFolders.length > 0) {
    rows.push({
      isHeader: true,
      group: "folders",
      text: `工作区 / 新建 (${matchedFolders.length})`,
    });
    for (const item of matchedFolders) rows.push({ isHeader: false, item });
  }
  if (matchedSessions.length > 0) {
    rows.push({
      isHeader: true,
      group: "sessions",
      text: `最近历史会话 (${matchedSessions.length})`,
    });
    for (const item of matchedSessions) rows.push({ isHeader: false, item });
  }
  return rows;
}

function createProjectFromTemplate(projName) {
  const targetDir = path.join(PROJECTS_DIR, projName);
  fs.mkdirSync(targetDir, { recursive: true });
  if (fs.existsSync(TEMPLATE_DIR)) {
    fs.cpSync(TEMPLATE_DIR, targetDir, { recursive: true, force: false });
  }
  return targetDir;
}

function executeSelection(selection, { outFile, launch }) {
  let targetDir = selection.targetDir || WS_ROOT;
  let sessionPath = selection.sessionPath || "";
  let sessionName = selection.sessionName || "";

  if (selection.kind === "action_new_project") {
    targetDir = createProjectFromTemplate(selection.projectName);
    console.log(`[pi-ws] Created project: ${targetDir}`);
  } else if (selection.kind === "action_clone_repo") {
    fs.mkdirSync(PROJECTS_DIR, { recursive: true });
    targetDir = path.join(PROJECTS_DIR, selection.projectName);
    console.log(`[pi-ws] Cloning ${selection.gitUrl} -> ${targetDir}`);
    const cloneRes = spawnSync("git", ["clone", selection.gitUrl, targetDir], {
      stdio: "inherit",
      env: process.env,
    });
    if (cloneRes.error) {
      console.error(`[pi-ws] Failed to run git: ${cloneRes.error.message}`);
      return 1;
    }
    if ((cloneRes.status ?? 1) !== 0) {
      return cloneRes.status ?? 1;
    }
  }

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  if (outFile) {
    fs.writeFileSync(
      outFile,
      JSON.stringify({ targetDir, sessionPath, sessionName, kind: selection.kind }, null, 2) + "\n",
      "utf8",
    );
  }

  if (!launch) {
    if (!outFile) {
      console.log(JSON.stringify({ targetDir, sessionPath, sessionName, kind: selection.kind }, null, 2));
    }
    return 0;
  }

  const piArgs = [];
  if (sessionPath) {
    console.log(`[pi-ws] Resuming session in ${targetDir}`);
    piArgs.push("--session", sessionPath);
  } else if (sessionName) {
    console.log(`[pi-ws] Starting new named session "${sessionName}" in ${targetDir}`);
    piArgs.push("--name", sessionName);
  } else {
    console.log(`[pi-ws] Starting new session in ${targetDir}`);
  }

  if (fs.existsSync(PI_CLI_JS)) {
    const res = spawnSync(process.execPath, [PI_CLI_JS, ...piArgs], {
      cwd: targetDir,
      stdio: "inherit",
      env: process.env,
    });
    if (res.error) {
      console.error(`[pi-ws] Failed to launch Pi: ${res.error.message}`);
      return 1;
    }
    return res.status ?? 0;
  }

  const fallbackRes = spawnSync("pi", piArgs, {
    cwd: targetDir,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  return fallbackRes.status ?? 0;
}

function runInteractiveMenu(folders, sessions, initialQuery) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      console.error("[pi-ws] Interactive menu requires a TTY terminal. Use `pi-ws list` or `pi-ws help`.");
      resolve(null);
      return;
    }

    let query = initialQuery || "";
    let rows = buildRows(folders, sessions, query);
    let selectableIndices = rows
      .map((r, idx) => (!r.isHeader ? idx : -1))
      .filter((idx) => idx >= 0);
    let cursorPos = 0;
    let scrollTop = 0;
    let finished = false;

    // Inline prompt state (null when browsing list)
    // promptState = { kind: 'name_session'|'new_project'|'clone_repo', title, placeholder, input, error, baseItem }
    let promptState = null;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      process.stdin.removeListener("data", onData);
      process.stdout.removeListener("resize", render);
      try {
        if (process.stdin.isTTY) process.stdin.setRawMode(false);
      } catch {}
      process.stdin.pause();
      process.stdout.write(ANSI.showCursor + ANSI.altExit);
    };

    const rebuild = () => {
      rows = buildRows(folders, sessions, query);
      selectableIndices = rows
        .map((r, idx) => (!r.isHeader ? idx : -1))
        .filter((idx) => idx >= 0);
      if (selectableIndices.length === 0) {
        cursorPos = 0;
        scrollTop = 0;
        return;
      }
      cursorPos = Math.min(cursorPos, selectableIndices.length - 1);
    };

    const render = () => {
      const cols = Math.max(56, process.stdout.columns || 100);
      const totalRows = Math.max(14, process.stdout.rows || 30);
      const headerHeight = 4;
      const footerHeight = promptState ? 6 : 3;
      const listHeight = Math.max(4, totalRows - headerHeight - footerHeight);
      const dividerWidth = Math.min(cols - 1, 100);

      const selectedRowIdx =
        selectableIndices.length > 0 ? selectableIndices[cursorPos] : -1;

      if (selectedRowIdx >= 0) {
        const minTarget =
          selectedRowIdx > 0 && rows[selectedRowIdx - 1]?.isHeader
            ? selectedRowIdx - 1
            : selectedRowIdx;
        if (minTarget < scrollTop) scrollTop = minTarget;
        if (selectedRowIdx >= scrollTop + listHeight) {
          scrollTop = selectedRowIdx - listHeight + 1;
        }
      } else {
        scrollTop = 0;
      }

      const out = [];
      out.push(ANSI.clearHome);
      out.push(
        `${ANSI.bold}${ANSI.cyan}Pi_workspace Launcher${ANSI.reset}  ${ANSI.dim}${WS_ROOT}${ANSI.reset}`,
      );
      out.push(
        `${ANSI.dim}↑/↓ 选择 · Tab 切换分组 · Enter 进入/新建 · Ctrl+N 命名新会话 · 输入过滤 · Esc 退出${ANSI.reset}`,
      );
      out.push(
        `${ANSI.bold}Filter:${ANSI.reset} ${query ? `${ANSI.fgBright}${query}${ANSI.reset}` : `${ANSI.dim}(直接键入关键字筛选...)${ANSI.reset}`}`,
      );
      out.push(`${ANSI.gray}${"─".repeat(dividerWidth)}${ANSI.reset}`);

      if (rows.length === 0) {
        out.push(
          `  ${ANSI.yellow}没有匹配 "${query}" 的工作区或历史会话，按 Backspace 或 Esc 清空筛选。${ANSI.reset}`,
        );
      } else {
        const slice = rows.slice(scrollTop, scrollTop + listHeight);
        for (let i = 0; i < slice.length; i++) {
          const rowIdx = scrollTop + i;
          const row = slice[i];
          if (row.isHeader) {
            const label = `── ${row.text} `;
            const dashCount = Math.max(2, dividerWidth - displayWidth(label));
            out.push(`${ANSI.bold}${ANSI.gray}${label}${"─".repeat(dashCount)}${ANSI.reset}`);
            continue;
          }
          const item = row.item;
          const isSelected = rowIdx === selectedRowIdx;
          const pointer = isSelected ? `${ANSI.cyan}❯${ANSI.reset}` : " ";
          const tagStr = `[${item.tag}]`;
          const tagWidth = 14;
          const paddedTag = padRightWidth(tagStr, tagWidth);

          const rightMeta = item.meta ? `  ${item.meta}` : "";
          const rightWidth = displayWidth(rightMeta);
          const titleAvail = Math.max(12, cols - 4 - tagWidth - 1 - rightWidth);
          const titleText = padRightWidth(item.title, titleAvail);

          if (isSelected) {
            out.push(
              `${ANSI.bgSelect}${pointer} ${ANSI.bold}${item.tagColor}${paddedTag}${ANSI.reset}${ANSI.bgSelect} ${ANSI.bold}${ANSI.fgBright}${titleText}${ANSI.reset}${ANSI.bgSelect}${ANSI.dim}${rightMeta}${ANSI.reset}`,
            );
          } else {
            out.push(
              `${pointer} ${item.tagColor}${paddedTag}${ANSI.reset} ${titleText}${ANSI.dim}${rightMeta}${ANSI.reset}`,
            );
          }
        }
      }

      const renderedListLines =
        rows.length === 0 ? 1 : Math.min(rows.length - scrollTop, listHeight);
      for (let pad = renderedListLines; pad < listHeight; pad++) {
        out.push("");
      }

      out.push(`${ANSI.gray}${"─".repeat(dividerWidth)}${ANSI.reset}`);

      if (promptState) {
        out.push(`${ANSI.bold}${ANSI.cyan}${promptState.title}${ANSI.reset}`);
        const inputDisplay = promptState.input
          ? `${ANSI.fgBright}${promptState.input}${ANSI.reset}${ANSI.cyan}█${ANSI.reset}`
          : `${ANSI.cyan}█${ANSI.reset} ${ANSI.dim}${promptState.placeholder}${ANSI.reset}`;
        out.push(`> ${inputDisplay}`);
        if (promptState.error) {
          out.push(`${ANSI.red}✗ ${promptState.error}${ANSI.reset}`);
        } else {
          out.push(`${ANSI.dim}Enter 确认 · Ctrl+U 清空 · Esc 返回列表${ANSI.reset}`);
        }
      } else if (selectedRowIdx >= 0) {
        const cur = rows[selectedRowIdx].item;
        let actionHint = "";
        if (cur.kind === "session") {
          actionHint = `Enter 续聊历史会话 -> ${cur.subtitle}`;
        } else if (cur.kind === "action_new_project") {
          actionHint = `Enter 输入项目名并在 ${PROJECTS_DIR} 下创建独立项目`;
        } else if (cur.kind === "action_clone_repo") {
          actionHint = `Enter 输入仓库 URL 并通过本地代理克隆到 ${PROJECTS_DIR}`;
        } else {
          actionHint = `Enter 新会话 / Ctrl+N 命名新会话 -> ${cur.subtitle}`;
        }
        const scrollHint =
          rows.length > listHeight ? `  (${cursorPos + 1}/${selectableIndices.length})` : "";
        out.push(
          `${ANSI.dim}${truncateWidth(actionHint, cols - 2 - scrollHint.length)}${scrollHint}${ANSI.reset}`,
        );
      } else {
        out.push("");
      }

      process.stdout.write(out.join("\r\n"));
    };

    const moveCursor = (delta) => {
      if (selectableIndices.length === 0) return;
      cursorPos = (cursorPos + delta + selectableIndices.length) % selectableIndices.length;
      render();
    };

    const switchGroup = () => {
      if (selectableIndices.length === 0) return;
      const curGroup = rows[selectableIndices[cursorPos]].item.group;
      const nextIdx = selectableIndices.findIndex(
        (rowIdx) => rows[rowIdx].item.group !== curGroup,
      );
      if (nextIdx >= 0) {
        cursorPos = nextIdx;
        render();
      }
    };

    const stripBracketedPaste = (str) =>
      str.replace(/\x1b\[200~/g, "").replace(/\x1b\[201~/g, "");

    const handlePromptKey = (raw) => {
      const s = stripBracketedPaste(raw);

      if (s === "\x03") {
        cleanup();
        resolve(null);
        return;
      }
      if (s === "\x1b") {
        promptState = null;
        render();
        return;
      }
      if (s === "\x15") {
        promptState.input = "";
        promptState.error = "";
        render();
        return;
      }
      if (s === "\x7f" || s === "\x08") {
        promptState.input = Array.from(promptState.input).slice(0, -1).join("");
        promptState.error = "";
        render();
        return;
      }
      if (s === "\r" || s === "\n") {
        const val = promptState.input.trim();
        if (promptState.kind === "name_session") {
          const item = promptState.baseItem;
          cleanup();
          resolve({
            kind: "workspace",
            targetDir: item.targetDir,
            sessionPath: "",
            sessionName: val,
          });
          return;
        }
        if (promptState.kind === "new_project") {
          const err = validateProjectName(val);
          if (err) {
            promptState.error = err;
            render();
            return;
          }
          const targetDir = path.join(PROJECTS_DIR, val);
          if (fs.existsSync(targetDir)) {
            promptState.error = `项目 "${val}" 已存在，请换个名称或按 Esc 返回直接打开`;
            render();
            return;
          }
          cleanup();
          resolve({
            kind: "action_new_project",
            projectName: val,
            targetDir,
            sessionPath: "",
            sessionName: "",
          });
          return;
        }
        if (promptState.kind === "clone_repo") {
          if (!val) {
            promptState.error = "请输入 Git 仓库地址";
            render();
            return;
          }
          const parts = val.split(/\s+/).filter(Boolean);
          const gitUrl = parts[0];
          const projName = parts[1] || deriveRepoName(gitUrl);
          const err = validateProjectName(projName);
          if (err) {
            promptState.error = `无法确定合法目录名（${err}），可在 URL 后加空格指定目录名`;
            render();
            return;
          }
          const targetDir = path.join(PROJECTS_DIR, projName);
          if (fs.existsSync(targetDir)) {
            promptState.error = `目标目录 projects\\${projName} 已存在，请在 URL 后指定其他目录名`;
            render();
            return;
          }
          cleanup();
          resolve({
            kind: "action_clone_repo",
            gitUrl,
            projectName: projName,
            targetDir,
            sessionPath: "",
            sessionName: "",
          });
          return;
        }
        return;
      }

      // Ignore other ANSI / control sequences
      if (s.startsWith("\x1b") || s.charCodeAt(0) < 0x20) {
        return;
      }

      const cleaned = s.replace(/[\r\n]+/g, "");
      if (cleaned) {
        promptState.input += cleaned;
        promptState.error = "";
        render();
      }
    };

    const onData = (buf) => {
      const s = buf.toString("utf8");

      if (promptState) {
        handlePromptKey(s);
        return;
      }

      // Ctrl+C
      if (s === "\x03") {
        cleanup();
        resolve(null);
        return;
      }

      // Ctrl+N: start a named new session in selected workspace
      if (s === "\x0e") {
        if (selectableIndices.length === 0) return;
        const cur = rows[selectableIndices[cursorPos]].item;
        if (cur.kind === "workspace") {
          promptState = {
            kind: "name_session",
            title: `新建命名会话 -> [${cur.tag}] ${cur.title}`,
            placeholder: "输入会话名（例如：论文图表绘制，直接回车则不命名）",
            input: "",
            error: "",
            baseItem: cur,
          };
          render();
        }
        return;
      }

      // Enter
      if (s === "\r" || s === "\n") {
        if (selectableIndices.length === 0) return;
        const chosen = rows[selectableIndices[cursorPos]].item;
        if (chosen.kind === "action_new_project") {
          promptState = {
            kind: "new_project",
            title: `新建独立项目 -> ${PROJECTS_DIR}\\<项目名>`,
            placeholder: "输入新项目目录名（例如：my-app）",
            input: "",
            error: "",
            baseItem: chosen,
          };
          render();
          return;
        }
        if (chosen.kind === "action_clone_repo") {
          promptState = {
            kind: "clone_repo",
            title: `克隆 Git 仓库 -> ${PROJECTS_DIR}\\`,
            placeholder: "粘贴仓库 URL（可选：空格 + 自定义目录名）",
            input: "",
            error: "",
            baseItem: chosen,
          };
          render();
          return;
        }
        cleanup();
        resolve({
          kind: chosen.kind,
          targetDir: chosen.targetDir,
          sessionPath: chosen.sessionPath || "",
          sessionName: "",
        });
        return;
      }

      // Escape
      if (s === "\x1b") {
        if (query.length > 0) {
          query = "";
          rebuild();
          render();
        } else {
          cleanup();
          resolve(null);
        }
        return;
      }

      // Arrow keys & PageUp/PageDown
      if (s === "\x1b[A") {
        moveCursor(-1);
        return;
      }
      if (s === "\x1b[B") {
        moveCursor(1);
        return;
      }
      if (s === "\x1b[5~") {
        moveCursor(-5);
        return;
      }
      if (s === "\x1b[6~") {
        moveCursor(5);
        return;
      }

      // Tab: switch between folders and sessions
      if (s === "\t") {
        switchGroup();
        return;
      }

      // Backspace
      if (s === "\x7f" || s === "\x08") {
        if (query.length > 0) {
          query = Array.from(query).slice(0, -1).join("");
          rebuild();
          render();
        }
        return;
      }

      // Ctrl+U: clear query
      if (s === "\x15") {
        if (query.length > 0) {
          query = "";
          rebuild();
          render();
        }
        return;
      }

      const stripped = stripBracketedPaste(s);
      if (!stripped || stripped.startsWith("\x1b") || stripped.charCodeAt(0) < 0x20) {
        return;
      }

      query += stripped.replace(/[\r\n]+/g, "");
      rebuild();
      render();
    };

    process.stdout.write(ANSI.altEnter + ANSI.hideCursor);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
    process.stdout.on("resize", render);
    render();
  });
}

async function main() {
  const { outFile, dumpJson, launch, query } = parseCliArgs(process.argv.slice(2));
  const folders = collectWorkspaceItems();
  const sessions = await collectSessionItems();

  if (dumpJson) {
    const rows = buildRows(folders, sessions, query);
    console.log(
      JSON.stringify(
        {
          workspaceRoot: WS_ROOT,
          piCliExists: fs.existsSync(PI_CLI_JS),
          folders: folders.map(({ kind, tag, title, meta, targetDir }) => ({
            kind,
            tag,
            title,
            meta,
            targetDir,
          })),
          sessions: sessions.map(({ tag, title, meta, targetDir, sessionId, sessionPath }) => ({
            tag,
            title,
            meta,
            targetDir,
            sessionId,
            sessionPath,
          })),
          filteredCount: rows.filter((r) => !r.isHeader).length,
        },
        null,
        2,
      ),
    );
    return 0;
  }

  const selection = await runInteractiveMenu(folders, sessions, query);
  if (!selection) {
    return 0;
  }
  return executeSelection(selection, { outFile, launch });
}

const code = await main();
process.exit(code);
