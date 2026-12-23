# Pi_workspace

`D:\Pi\Pi_workspace` 是 Pi Coding Agent 的总工作区，采用“**总控 + 公共底座 + 日常区 + 独立项目区**”四层结构，结合 Pi 按目录隔离会话的机制，实现会话清晰分类、多项目环境零冲突。

## 目录结构

```text
D:\Pi\Pi_workspace\
├── AGENTS.md                 # 总工作区规范（Daily 与所有 projects 自动继承）
├── README.md                 # 本说明文档
├── pi-ws.cmd                 # Windows 统一快捷启动器（已全局注册 pi-ws 命令）
├── agent-kit/                # 【全局 Pi 资产真源】自定义 skills / prompts 与脱敏配置模板
│   ├── skills/               # 目录联接/软链至全局 agent/skills（如 pi-python-workflow）
│   ├── prompts/              # 目录联接/软链至全局 agent/prompts（/py-check、/new-task）
│   └── settings.template.json
├── bootstrap/                # 【换机搭建与跨平台自举】
│   ├── setup-win.cmd         # Windows 一键建立联接与注册 pi-ws 包装脚本
│   └── AI_BOOTSTRAP.md       # 换新机（尤其是 Ubuntu/Linux）时交给 AI 的自举适配指南
├── _infra/                   # 【公共底座】共享 CPython、共享 uv 缓存、日常默认 .venv、诊断/测试
│   ├── .python-local/        # 共享独立 Python 3.11.18（git 忽略）
│   ├── .uv-cache/            # 共享 uv 包缓存（git 忽略）
│   ├── .venv/                # 日常/底座默认虚拟环境（git 忽略）
│   ├── pi-ws-menu.mjs        # 跨平台 Node.js 交互式启动菜单
│   ├── uv-local.cmd / .sh    # 底座隔离 uv + 代理入口
│   ├── proxy-check.py        # 代理桥接与 HTTPS 连通性诊断
│   ├── smoke.py              # 底座全链路冒烟测试
│   └── src/ / tests/ / checks/
├── Daily/                    # 【日常会话区】独立会话桶，放临时脚本与零散产物（scripts/outputs 均忽略）
│   ├── AGENTS.md
│   ├── scripts/
│   └── outputs/
└── projects/                 # 【独立项目区】一项目一目录，独立 Git、独立 .venv、独立会话桶
    └── _template/            # 新项目脚手架模板（其余项目目录已被 .gitignore 隔离）
```

> 通用技能（`agent-kit/skills/`）与 Slash 模板（`agent-kit/prompts/`）以本仓库为唯一真源，通过目录联接/软链接映射到全局 `D:\Pi\agent\`（Linux 下对应 `~/.pi/agent/`）；修改任一边即可实时生效并统一 `git push` 留存。`auth.json`、`models.json`、`sessions/` 等敏感/运行态数据始终留在仓库外部，永不入仓。

## 快捷命令 `pi-ws`

`pi-ws` 已桥接到 `D:\Pi\npm\pi-ws.cmd`（位于 PATH 中），在任意终端、任意目录均可直接运行：

```powershell
pi-ws                         # 弹出上下键交互菜单（工作区/新建项目/克隆仓库 + 历史会话，Ctrl+N 命名新会话）
pi-ws root                    # 直接进入 Pi_workspace 根目录启动 Pi（总控/基建维护）
pi-ws daily                   # 进入 Daily\ 启动 Pi（日常会话）
pi-ws new <项目名>            # 基于 _template 创建 projects\<项目名>\ 并启动 Pi
pi-ws open <项目名>           # 进入已有 projects\<项目名>\ 并启动 Pi
pi-ws clone <git-url> [目录名] # 带本地代理克隆仓库到 projects\ 并进入启动 Pi
pi-ws list                    # 查看 Daily 与 projects\ 下的所有项目
pi-ws check                   # 运行底座全套体检（proxy-check + smoke + pytest）
pi-ws help                    # 查看帮助
```

所有启动子命令末尾都可以透传 Pi 参数，例如：
```powershell
pi-ws daily --continue        # 继续最近一条日常会话
pi-ws open my-app --resume    # 打开 my-app 的会话选择器
```

## 会话分类小技巧

- 在对应目录内输入 `/resume` 默认只看当前区会话；常用快捷键：`Ctrl+R` 改名、`Ctrl+N` 仅看已命名、`Ctrl+P` 显示路径、`Ctrl+D` 删除。
- 开新话题时顺手执行 `/name 主题名`，历史记录一目了然。
- 日常聊着聊着升级为正式项目：新建项目目录后执行 `pi --fork <旧会话ID>` 即可把上下文无损带入新项目。

## 换机搭建与 Ubuntu 跨平台维护

- **Windows 新机**：克隆本仓库后运行 `bootstrap\setup-win.cmd`，再按提示合并 `agent-kit\settings.template.json` 并执行 `pi-ws check`。
- **Ubuntu / Linux 新机**：克隆本仓库后打开 Pi，直接让 AI 按 `bootstrap/AI_BOOTSTRAP.md` 切短期分支（如 `feat/ubuntu-support`）完成 `pi-ws.sh` 及跨平台适配，验收通过后合并回 `main`，保持双平台共享同一套最新 Skill、Prompt 与规范。
