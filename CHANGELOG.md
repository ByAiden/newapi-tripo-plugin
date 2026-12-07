---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.2.0
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---

# Changelog

## [1.2.0]

### Added

- H3.5 Preview geometry model `v3.5-20261108` on text, image and multiview to 3D, with its own reservation table from Tripo's preview prices: base 0.30 USD for every input type, texture +0.10, HD texture +0.10, 8K texture +0.20, HD geometry +0.15 and parts +0.30. It takes `upscale` and triangle `face_limit` up to 2,000,000, or 5,000,000 with detailed geometry.
- A `usd` usage field ("Tripo USD cost unit price") beside `credits`. It reserves the list price in USD and settles on the `cost_amount` Tripo reports since its switch to USD balances. The recommended expression is now `tier("base", u("usd"))`.
- The task reply of `GET /v3/tasks/{task_id}` carries `cost_amount` and `currency` on finished tasks, so a gateway in front settles `usd` on the same amount.

### Changed

- `texture_quality: "fast"` is accepted without `texture_version: "v3.5-20260815"`, since Tripo now runs it on texture v3.5 when the version is omitted or `v3.0-20250812`. It is still refused with `v2.5-20250123`.

### Deprecated

- `v2.5-20250123`: Tripo's docs list it as retired since 2026-12-01 (HTTP 400, code 2015) as a geometry model, texture version and texture model. It stays in the model list for existing channels and will be dropped in a later version.

### Migration

- Existing `tier("base", u("credits") * 0.01)` expressions keep working and charge the same. To move to USD, replace them with `tier("base", u("usd"))` (times your margin), and add and price `v3.5-20261108` on the channels that should offer H3.5. Through another New API gateway, upgrade the gateway that calls Tripo first so its task replies carry `cost_amount`.
