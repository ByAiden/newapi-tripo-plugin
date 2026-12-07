---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.2.0
locale: "zh-CN"
---

# Changelog

## [1.2.0]

### Added

- 新增 H3.5 预览版几何模型 `v3.5-20261108`，支持文生、图生和多视图生 3D，并按 Tripo 预览价单独预扣：所有输入类型基础价 0.30 美元，贴图 +0.10，高清贴图 +0.10，8K 贴图 +0.20，高清几何 +0.15，部件 +0.30。支持 `upscale`，三角面 `face_limit` 最高 2,000,000，高清几何时 5,000,000。
- 在 `credits` 旁新增用量字段 `usd`（「Tripo 美元费用单价」）。按美元预扣原价，并按 Tripo 改用美元余额后返回的 `cost_amount` 结算。推荐表达式改为 `tier("base", u("usd"))`。
- `GET /v3/tasks/{task_id}` 的任务回复在任务完成后带上 `cost_amount` 和 `currency`，前面一层网关据此按相同金额结算 `usd`。

### Changed

- `texture_quality: "fast"` 不再要求 `texture_version: "v3.5-20260815"`，因为 Tripo 现在在省略版本或填 `v3.0-20250812` 时都用 v3.5 贴图模型运行；与 `v2.5-20250123` 搭配时仍会拒绝。

### Deprecated

- `v2.5-20250123`：Tripo 文档显示它自 2026-12-01 起已退役（HTTP 400，code 2015），包括几何模型、贴图版本和贴图模型。为兼容已有渠道暂时保留在模型列表中，后续版本会删除。

### Migration

- 已有的 `tier("base", u("credits") * 0.01)` 表达式继续有效，收费不变。如需改用美元，替换为 `tier("base", u("usd"))`（再乘以加价系数），并在要提供 H3.5 的渠道中添加 `v3.5-20261108` 并为其定价。经由另一个 New API 网关时，请先升级直接调用 Tripo 的那一层，使其任务回复带上 `cost_amount`。
