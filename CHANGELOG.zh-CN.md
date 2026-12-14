---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.2.2
locale: "zh-CN"
---

# Changelog

## [1.2.2]

### Added

- 格式转换（`tripo-convert`）支持并转发 Tripo 的 `scale_mode`（`factor`、`height`、`longest_side`）和 `scale_value`。除 `scale_mode: "factor"` 且 `scale_value: 1` 外，一律按高级价（0.10 美元）预扣；结算仍以 Tripo 返回的实际费用为准。
- 以下格式转换请求在发送和扣费之前即被拒绝：`scale_mode` 与 `scale_value` 未同时传入；与 `scale_factor` 同时使用；OBJ 使用 `factor` 以外的模式；目标尺寸超出 Tripo 的范围（STL、3MF 为 0.001 到 10 米，GLTF、USDZ、FBX 为 0.001 到 1000 米）；FBX 使用 `height` 或 `longest_side` 时 `fbx_preset` 不是 `blender` 或 `bake_scale`。不带这些字段的请求行为不变。
