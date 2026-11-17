---
translations:
  zh-CN: README.zh-CN.md
---
# Tripo

**English** | [简体中文](README.zh-CN.md)

Generates 3D models from text, an image or multiview images with Tripo's H Series and P Series models, generates Gaussian splats from an image, and runs Tripo's model processing steps (texture, format conversion, auto rigging, animation retargeting and retopology) through the [Tripo API v3](https://developers.tripo3d.ai/).

## Channel setup

- Install the plugin, then add a channel of the Task Plugin type and bind it to `byaiden_tripo`.
- Paste a Tripo API key from the [Tripo console](https://developers.tripo3d.ai/en/keys) as the channel key. The plugin sends it as `Authorization: Bearer TRIPO_API_KEY`.
- Leave the API address empty to use `https://openapi.tripo3d.ai`. Keys from the China site use `https://openapi.tripo3d.com`; enter that address instead. Leave `/v3` off the end.
- Add the models you offer to the channel (see the table below). A channel can also offer them under other names through model mapping.

## Models and endpoints

Clients call Tripo's own v3 paths and request bodies. Each path is also served under the plugin prefix, for example `/byaiden_tripo/v3/generation/text-to-model`. Native routes accept `Authorization: Bearer GATEWAY_TOKEN` only.

| Endpoint | What it does | Gateway model |
| --- | --- | --- |
| `POST /v3/generation/text-to-model` | Text to 3D | `v3.1-20260211`, `v3.0-20250812`, `v2.5-20250123` (H Series), `P1-20260311`, `P2-20260801` (P Series), named in the body's `model` |
| `POST /v3/generation/image-to-model` | Image to 3D | same as above |
| `POST /v3/generation/multiview-to-model` | 2 to 4 views (front required) to 3D | same as above |
| `POST /v3/generation/image-to-splat` | Image to Gaussian splat (`.splat`) | `tripo-splat` |
| `POST /v3/models/texture` | New texture for an existing model | `tripo-texture` |
| `POST /v3/models/convert` | Convert to GLTF, FBX, USDZ, OBJ, STL or 3MF | `tripo-convert` |
| `POST /v3/animations/rig` | Auto rigging | `tripo-rig` |
| `POST /v3/animations/retarget` | Apply 1 to 5 preset animations to a rigged model | `tripo-retarget` |
| `POST /v3/mesh/decimate` | Retopology (`v1.0`, `v2.0`, `v3.0`) | `tripo-retopology` |
| `GET /v3/tasks/{task_id}` | Task status and outputs | |

On the processing endpoints the body's `model` is Tripo's version field (texture, rig or retopology version), as in Tripo's docs; the gateway bills those tasks under the gateway model in the table.

Request example:

```bash
curl https://your-gateway.example/v3/generation/text-to-model \
  -H "Authorization: Bearer $GATEWAY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model": "v3.1-20260211", "prompt": "a red panda wearing a scarf", "texture_quality": "detailed"}'
```

The reply is `{"code": 0, "data": {"task_id": "task_..."}}`. Poll `GET /v3/tasks/task_...` until `status` is `success`. The reply keeps Tripo's task object; `output.model_url` and `output.rendered_image_url` are gateway download addresses that keep working after Tripo's own links expire (about five minutes). On finished tasks `credits_consumed` is the credit count the gateway billed.

### Inputs

- Images (`input`, `inputs`, `texture_prompt.image`, `texture_prompt.images`, `style_image`) must be public `http(s)` URLs, given as a string or `{"url": ...}`. Tripo file tokens and inline data are rejected: a file token names a file in the gateway's own Tripo account.
- Multiview `inputs` takes Tripo's view-key form (`[{"front": url}, {"back": url}]`) or the positional form (`[front, left, back, right]`, `""` for a missing view).
- Model inputs of the processing endpoints are a public model URL or the gateway task id of an earlier task of this plugin. The gateway checks that the task belongs to the caller and sends Tripo's own id upstream. Retargeting takes the task id of a rigged model only.
- Fields not listed in Tripo's docs for that endpoint and model are rejected, as are `callback_url` / webhooks.

## Billing

The price table has one field, "Tripo credit unit price". Every task is charged by the Tripo credits it costs. Tripo sells credits at 1 credit = 0.01 USD, so the list-price expression is the same for every model:

| Gateway model | Recommended expression (list price) | Example |
| --- | --- | --- |
| `v3.1-20260211`, `v3.0-20250812`, `v2.5-20250123` | `tier("base", u("credits") * 0.01)` | text to 3D with standard texture: 20 credits = 0.20 USD = 100000 quota |
| `P1-20260311` | `tier("base", u("credits") * 0.01)` | text to 3D with standard texture: 40 credits = 0.40 USD |
| `P2-20260801` | `tier("base", u("credits") * 0.01)` | image to 3D with standard texture: 110 credits = 1.10 USD |
| `tripo-splat` | `tier("base", u("credits") * 0.01)` | 30 credits = 0.30 USD |
| `tripo-texture` | `tier("base", u("credits") * 0.01)` | standard 10, HD 20, 8K 30 credits |
| `tripo-convert` | `tier("base", u("credits") * 0.01)` | basic 5, advanced 10 credits |
| `tripo-rig` | `tier("base", u("credits") * 0.01)` | 25 credits |
| `tripo-retarget` | `tier("base", u("credits") * 0.01)` | 10 credits per animation |
| `tripo-retopology` | `tier("base", u("credits") * 0.01)` | v1.0 10, v2.0 30, v3.0 35 (quad 40) credits |

Multiply `0.01` by your margin (for example `0.012` for 20 percent). Quota is USD x 500000.

- At submission the gateway reserves the credits from Tripo's published price table (developers.tripo3d.ai/en/pricing): the base price by series and input type, plus texture (+10), HD texture (+10), 8K texture (+20), HD geometry (+20), quad (+5, H Series), smart low-poly (+10) and parts (+20). The plugin always sends `texture` and `pbr` so the reservation matches what Tripo renders.
- When the task succeeds, it settles on the `credits_consumed` Tripo reports, which can be fractional on discounted accounts. A missing or zero value keeps the reservation.
- Failed and cancelled tasks are refunded; Tripo does not charge them either.
- Format conversion is billed at the advanced price when any of `quad`, `face_limit`, `flatten_bottom`, `flatten_bottom_threshold`, `texture_size`, `texture_format`, `pivot_to_center_bottom` or `scale_factor` has a non-default value.

## Outputs

A successful task lists up to two artifacts: `model` (the 3D file: GLB by default, FBX with quad output, the converted format, or `.splat`) and `preview` (the rendered image, when Tripo returns one). Downloads ask Tripo for a fresh link first and are served without the channel key.

## Through another New API gateway

A second gateway can sell Tripo through yours. Install this plugin, 1.1.0 or later, on both gateways:

- On the gateway that calls Tripo, set up the Task Plugin channel above.
- On the other gateway, create a **New API** channel (type 60). Its base URL is the first gateway's address and its key is a token from the first gateway. Pick `byaiden_tripo` under Upstream task plugins and add the Tripo models.

The outer gateway sends Tripo's own requests to the first gateway's `/byaiden_tripo/v3/...` paths with the token as a Bearer key and polls `/byaiden_tripo/v3/tasks/{task_id}` there. Processing tasks may reference an outer task id; the outer gateway passes on the first gateway's id. Models and previews download from the first gateway's `/v1/tasks/{task_id}/artifacts/{key}/content` with the token. Both gateways reserve the list price and settle on `credits_consumed`, which the first gateway's task reply carries, so the expressions above charge the same credits on both. Against a first gateway older than 1.1.0 the outer gateway keeps the reserved list price.

## Limits

- Not offered: Tripo's image generation, multiview image generation, mesh segmentation and completion, smart UV, rig check and model import, file uploads, and the account endpoints.
- Tripo task creation is not idempotent: a retried submission creates and charges a new task.
- Prompts are at most 1024 characters, negative prompts 255; face limits follow Tripo's per-model ranges.
