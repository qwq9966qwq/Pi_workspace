# Daily 日常会话区规范

本目录 (`D:\Pi\Pi_workspace\Daily`) 专用于日常问答、临时脚本、资料整理与一次性小任务，自动继承上层 `D:\Pi\Pi_workspace\AGENTS.md`。

- **脚本位置**：临时可复用脚本放到 `scripts/`。
- **产物位置**：生成的文档、图表、数据等交付物默认放到 `outputs/YYYY-MM/<任务名>/`（不纳入总工作区 Git）。
- **运行 Python**：
  - Git Bash：`../_infra/uv-local.sh run --locked python <脚本.py>`
  - PowerShell / CMD：`..\_infra\uv-local.cmd run --locked python <脚本.py>`
  - 若需要一次性第三方包，可直接 `uv run --with <包名> python <脚本.py>`（自动复用 `_infra/.uv-cache` 与本地代理）。
- **升级为正式项目**：如果某个日常任务演进为长期项目，建议在 `..\projects\<项目名>\` 建立独立目录，并使用 `pi --fork <会话ID>` 将上下文无缝迁入项目区。
