---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.3.0
locale: "zh-CN"
---

# Changelog

## [1.3.0]

### Added

- 在三个生成接口用 `texture_version`、在贴图接口用 `model` 选择 `S-v1.0-20261209`。只接受标准质量，沿用标准价格。默认贴图仍为 v3.5，省略版本时保留原有去光照行为。
- 重拓扑 `v4.0` 支持 `smart_uv`，三角面目标为 500–20,000，预扣 0.35 美元，四边面目标为 500–25,000，预扣 0.40 美元。默认仍为 v2.0。

### Changed

- H3.5 已正式发布，模型 ID 和价格不变。双层网关请同时升级以使用新版本参数。
