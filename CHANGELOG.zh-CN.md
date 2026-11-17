---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.1.0
locale: "zh-CN"
---

# Changelog

## [1.1.0]

### Added

- 支持经由另一个 New API 网关调用。把本插件绑定到 New API 渠道（类型 60），Base URL 填运行本插件的网关地址，密钥填它的令牌。请求发往该网关的 `/byaiden_tripo/v3/...` 路由（令牌作 Bearer 密钥），任务在那里查询，模型与预览图经它的任务产物地址下载。
- `GET /v3/tasks/{task_id}` 的任务回复在任务完成后带上 `credits_consumed`，即网关计费用的积分数，前面一层网关据此按相同积分结算。
