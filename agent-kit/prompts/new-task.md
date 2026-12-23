---
description: 按 Pi_workspace 规范规划一个日常任务（Daily）或独立项目（projects）
argument-hint: "<task-or-project-name> [goal]"
---
请为 `${1:-untitled-task}` 规划工作目录与执行方案。
目标：${2:-请先向我确认具体目标}。
规范要求：
- 如果是一次性/日常任务：脚本放 `D:\Pi\Pi_workspace\Daily\scripts\`，交付物放 `D:\Pi\Pi_workspace\Daily\outputs\YYYY-MM\${1:-untitled-task}\`，运行 Python 使用 `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python ...`。
- 如果是需要长期迭代或独立依赖的项目：在 `D:\Pi\Pi_workspace\projects\${1:-untitled-task}\` 建立独立项目目录（独立 Git、独立 `.venv`，自动复用 `_infra` 缓存与代理）。
- 交付文件时明确列出实际文件路径，不覆盖用户已有重要文件。
