---
changelogVersion: 1
plugin: "byaiden_tripo"
version: 1.1.0
locale: "en"
translations:
  zh-CN: CHANGELOG.zh-CN.md
---

# Changelog

## [1.1.0]

### Added

- Works through another New API gateway. Bind the plugin to a New API channel (type 60) whose base URL is a gateway running this plugin and whose key is one of its tokens. Requests go to that gateway's `/byaiden_tripo/v3/...` routes with the token as a Bearer key, tasks are polled there, and models and previews download through its task artifact addresses.
- The task reply of `GET /v3/tasks/{task_id}` now carries `credits_consumed` on finished tasks: the credits the gateway billed, so a gateway in front settles on the same count.
