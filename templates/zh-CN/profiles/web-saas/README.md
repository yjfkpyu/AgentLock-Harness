---
status: Current
owner: docs-template
last_verified: 2026-09-29
---

# Web 与服务

适用于 Web 应用、服务及 SaaS。按实际产品明确请求、身份、权限和数据边界，不默认引入多租户或微服务。

## 初始化

```sh
node scripts/init-docs.mjs ../my-project --profile web-saas
```

默认预览；显式 --write 才创建且不覆盖已有文件。基础与增量文件以 [机器清单](../profiles.json) 和 [通用说明](../README.md) 为准，不重复维护最小文件列表。

## 核验重点

核对真实路由、前后端调用与数据访问路径；检查租户或权限要求时以实际产品范围为准。持久化、交互和部署文档按需要增加。

已有契约、任务或测试工具直接复用，专题内容可合并到真实项目来源；空白样板不能视为已启用能力。
