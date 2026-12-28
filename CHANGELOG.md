---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.3.0
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---

# Changelog

## [1.3.0]

### Added

- Select `S-v1.0-20261209` with `texture_version` on all three generation routes or `model` on the texture route. It accepts standard quality only at the standard price. Texture v3.5 remains the default with the same de-lighting behavior.
- Retopology `v4.0` supports `smart_uv` and targets 500–20,000 triangles (0.35 USD reserved) or 500–25,000 quads (0.40 USD reserved). The default remains v2.0.

### Changed

- H3.5 is generally available with the same model ID and prices. Upgrade both gateways to use the new version selectors in a two-layer setup.
