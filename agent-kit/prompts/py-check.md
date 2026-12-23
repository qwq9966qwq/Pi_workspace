---
description: 检查 Pi_workspace (_infra) 的 Python/uv 隔离环境、代理桥接与测试套件
argument-hint: "[extra-focus]"
---
请执行 `D:\Pi\Pi_workspace\_infra` 底座体检：
1. 运行 `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/proxy-check.py` 检查本地代理桥接与 PyPI/GitHub 连通性。
2. 运行 `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked python D:/Pi/Pi_workspace/_infra/smoke.py` 验证共享 Python、底座虚拟环境与锁文件一致性。
3. 运行 `D:/Pi/Pi_workspace/_infra/uv-local.sh run --locked pytest -c D:/Pi/Pi_workspace/_infra/pyproject.toml D:/Pi/Pi_workspace/_infra/tests` 执行完整测试套件。
4. 如指定了额外关注点，请一并排查：${1:-无额外关注点}。
最后简洁汇总各项检查结果与异常建议。
