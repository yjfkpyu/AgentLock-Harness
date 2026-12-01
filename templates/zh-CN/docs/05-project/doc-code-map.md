---
status: Draft
owner: project-owner
---

# 代码与文档反查

正式文档可在 front-matter 的 code_refs 声明仓库根相对路径或 glob。旧 code_owns 兼容同一语义。字段用于影响提示，不声明文件独占权。

```sh
node scripts/doc-map.mjs . --changed src/query/service.js
node scripts/doc-map.mjs . --json
```

脚本从已启用的文档扫描配置读取，不写回第二份映射表。支持 *、**、?，不执行文档中的命令。

同一代码被 API、安全和存储规范共同引用是正常情况，是否冲突取决于具体规则。没有匹配意味着“无映射提示”，不能证明无需文档或要求为所有代码补文档。

路径存在性仅能检查定位信息；实际行为与契约漂移仍需阅读代码和相关验证。只有项目确需长期展示时才接入自动生成视图，注明来源版本。
