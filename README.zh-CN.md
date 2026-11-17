---
locale: zh-CN
---
# Tripo

[English](README.md) | **简体中文**

通过 [Tripo API v3](https://developers.tripo3d.ai/) 使用 Tripo 的 H 系列和 P 系列模型，从文本、单张图片或多视图图片生成 3D 模型，从图片生成高斯泼溅（Gaussian splat），并执行 Tripo 的模型处理步骤（重新贴图、格式转换、自动绑骨、动画重定向和重拓扑）。

## 渠道配置

- 安装插件后，新增一个「任务插件」类型的渠道，并绑定到 `byaiden_tripo`。
- 在渠道密钥中填入 [Tripo 控制台](https://developers.tripo3d.ai/en/keys) 创建的 API Key，插件以 `Authorization: Bearer TRIPO_API_KEY` 发送。
- API 地址留空即使用 `https://openapi.tripo3d.ai`。中国站的密钥请填写 `https://openapi.tripo3d.com`。地址末尾不要带 `/v3`。
- 在渠道中添加要提供的模型（见下表），也可以通过模型映射以其他名称提供。

## 模型与接口

客户端直接调用 Tripo 自己的 v3 路径和请求体。每个路径也可在插件前缀下访问，例如 `/byaiden_tripo/v3/generation/text-to-model`。原生路由只接受 `Authorization: Bearer GATEWAY_TOKEN`。

| 接口 | 功能 | 网关模型 |
| --- | --- | --- |
| `POST /v3/generation/text-to-model` | 文生 3D | `v3.1-20260211`、`v3.0-20250812`、`v2.5-20250123`（H 系列），`P1-20260311`、`P2-20260801`（P 系列），在请求体 `model` 中指定 |
| `POST /v3/generation/image-to-model` | 图生 3D | 同上 |
| `POST /v3/generation/multiview-to-model` | 2 至 4 个视图（必须含正面）生成 3D | 同上 |
| `POST /v3/generation/image-to-splat` | 图片生成高斯泼溅（`.splat`） | `tripo-splat` |
| `POST /v3/models/texture` | 为已有模型重新贴图 | `tripo-texture` |
| `POST /v3/models/convert` | 转换为 GLTF、FBX、USDZ、OBJ、STL 或 3MF | `tripo-convert` |
| `POST /v3/animations/rig` | 自动绑骨 | `tripo-rig` |
| `POST /v3/animations/retarget` | 为已绑骨模型套用 1 至 5 个预设动画 | `tripo-retarget` |
| `POST /v3/mesh/decimate` | 重拓扑（`v1.0`、`v2.0`、`v3.0`） | `tripo-retopology` |
| `GET /v3/tasks/{task_id}` | 查询任务状态与产物 | |

在处理类接口中，请求体的 `model` 与 Tripo 文档一致，表示 Tripo 的版本字段（贴图、绑骨或重拓扑版本）；网关按上表中的网关模型计费。

请求示例：

```bash
curl https://your-gateway.example/v3/generation/text-to-model \
  -H "Authorization: Bearer $GATEWAY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model": "v3.1-20260211", "prompt": "a red panda wearing a scarf", "texture_quality": "detailed"}'
```

返回 `{"code": 0, "data": {"task_id": "task_..."}}`。轮询 `GET /v3/tasks/task_...` 直到 `status` 为 `success`。返回内容保留 Tripo 的任务对象；`output.model_url` 和 `output.rendered_image_url` 是网关下载地址，在 Tripo 自身链接过期（约五分钟）后仍然可用。任务完成后，`credits_consumed` 是网关计费用的积分数。

### 输入

- 图片（`input`、`inputs`、`texture_prompt.image`、`texture_prompt.images`、`style_image`）必须是公开的 `http(s)` URL，可写成字符串或 `{"url": ...}`。Tripo file token 和内联数据会被拒绝：file token 指向网关自己 Tripo 账户中的文件。
- 多视图 `inputs` 支持 Tripo 的视图键形式（`[{"front": url}, {"back": url}]`）或位置形式（`[front, left, back, right]`，缺少的视图用 `""`）。
- 处理类接口的模型输入可以是公开的模型 URL，或本插件之前任务的网关任务 ID。网关会校验任务属于调用者，并向上游发送 Tripo 自己的 ID。动画重定向只接受已绑骨模型的任务 ID。
- Tripo 文档中该接口和模型未列出的字段会被拒绝，`callback_url` / webhook 也会被拒绝。

## 计费

价格表只有一个字段「Tripo 积分单价」。每个任务按其消耗的 Tripo 积分计费。Tripo 的积分价格为 1 积分 = 0.01 美元，因此每个模型的原价表达式相同：

| 网关模型 | 推荐表达式（原价） | 示例 |
| --- | --- | --- |
| `v3.1-20260211`、`v3.0-20250812`、`v2.5-20250123` | `tier("base", u("credits") * 0.01)` | 文生 3D 标准贴图：20 积分 = 0.20 美元 = 100000 额度 |
| `P1-20260311` | `tier("base", u("credits") * 0.01)` | 文生 3D 标准贴图：40 积分 = 0.40 美元 |
| `P2-20260801` | `tier("base", u("credits") * 0.01)` | 图生 3D 标准贴图：110 积分 = 1.10 美元 |
| `tripo-splat` | `tier("base", u("credits") * 0.01)` | 30 积分 = 0.30 美元 |
| `tripo-texture` | `tier("base", u("credits") * 0.01)` | 标准 10、高清 20、8K 30 积分 |
| `tripo-convert` | `tier("base", u("credits") * 0.01)` | 基础 5、高级 10 积分 |
| `tripo-rig` | `tier("base", u("credits") * 0.01)` | 25 积分 |
| `tripo-retarget` | `tier("base", u("credits") * 0.01)` | 每个动画 10 积分 |
| `tripo-retopology` | `tier("base", u("credits") * 0.01)` | v1.0 10、v2.0 30、v3.0 35（四边面 40）积分 |

把 `0.01` 乘以你的加价系数即可（例如加价 20% 用 `0.012`）。额度 = 美元 x 500000。

- 提交时，网关按 Tripo 公布的价格表（developers.tripo3d.ai/en/pricing）预扣积分：按系列和输入类型取基础价，再加贴图（+10）、高清贴图（+10）、8K 贴图（+20）、高清几何（+20）、四边面（+5，H 系列）、智能低模（+10）和部件（+20）。插件始终显式发送 `texture` 和 `pbr`，使预扣与 Tripo 实际生成一致。
- 任务成功后，按 Tripo 返回的 `credits_consumed` 结算（折扣账户可能为小数）。缺失或为 0 时保持预扣值。
- 失败和取消的任务全额退款，Tripo 也不会对其收费。
- 格式转换中，`quad`、`face_limit`、`flatten_bottom`、`flatten_bottom_threshold`、`texture_size`、`texture_format`、`pivot_to_center_bottom` 或 `scale_factor` 任一取非默认值时按高级价计费。

## 产物

成功的任务最多列出两个产物：`model`（3D 文件：默认 GLB，四边面输出为 FBX，转换任务为目标格式，泼溅任务为 `.splat`）和 `preview`（Tripo 返回的渲染预览图）。下载时先向 Tripo 获取新链接，且不携带渠道密钥。

## 经由另一个 New API 网关

另一个网关可以通过你的网关转售 Tripo。两边都安装本插件 1.1.0 或更高版本：

- 直接调用 Tripo 的网关：按上文配置任务插件渠道。
- 另一个网关创建 **New API** 渠道（类型 60）：Base URL 填第一个网关的地址，密钥填第一个网关的令牌，在「上游任务插件」中选择 `byaiden_tripo`，并添加 Tripo 模型。

外层网关把 Tripo 原生请求发到第一个网关的 `/byaiden_tripo/v3/...` 路径，令牌作 Bearer 密钥，并在那里查询 `/byaiden_tripo/v3/tasks/{task_id}`。处理类任务可以引用外层任务 ID，外层网关会换成第一个网关的任务 ID。模型和预览图从第一个网关的 `/v1/tasks/{task_id}/artifacts/{key}/content` 用令牌下载。两层都按价目预扣，并按第一个网关任务回复里的 `credits_consumed` 结算，所以上面的表达式在两层收取相同的积分。如果第一个网关的插件早于 1.1.0，外层保持预扣的价目价。

## 限制

- 未提供：Tripo 的图片生成、多视图图片生成、网格分割与补全、智能 UV、绑骨检查、模型导入、文件上传和账户接口。
- Tripo 创建任务不是幂等的：重试提交会创建并计费一个新任务。
- 提示词最多 1024 个字符，反向提示词最多 255 个字符；面数限制遵循 Tripo 各模型的范围。
