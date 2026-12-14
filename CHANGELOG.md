---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.2.2
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---

# Changelog

## [1.2.2]

### Added

- Format conversion (`tripo-convert`) accepts Tripo's `scale_mode` (`factor`, `height`, `longest_side`) with `scale_value` and forwards them. Anything other than `scale_mode: "factor"` with `scale_value: 1` reserves the advanced price (0.10 USD); settlement still follows the cost Tripo reports.
- Format conversion requests are rejected before anything is sent or charged when `scale_mode` and `scale_value` are not sent together, when they are combined with `scale_factor`, when OBJ gets a mode other than `factor`, when a target size is outside Tripo's range (0.001 to 10 m for STL and 3MF, 0.001 to 1000 m for GLTF, USDZ and FBX), or when FBX with `height` or `longest_side` uses an `fbx_preset` other than `blender` or `bake_scale`. Requests without these fields are unchanged.
