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
| `POST /v3/generation/text-to-model` | Text to 3D | `v3.5-20261108` (H3.5), `v3.1-20260211`, `v3.0-20250812`, `v2.5-20250123` (H Series), `P1-20260311`, `P2-20260801` (P Series), named in the body's `model` |
| `POST /v3/generation/image-to-model` | Image to 3D | same as above |
| `POST /v3/generation/multiview-to-model` | 2 to 4 views (front required) to 3D | same as above |
| `POST /v3/generation/image-to-splat` | Image to Gaussian splat (`.splat`) | `tripo-splat` |
| `POST /v3/models/texture` | New texture for an existing model | `tripo-texture` |
| `POST /v3/models/convert` | Convert to GLTF, FBX, USDZ, OBJ, STL or 3MF | `tripo-convert` |
| `POST /v3/animations/rig` | Auto rigging | `tripo-rig` |
| `POST /v3/animations/retarget` | Apply 1 to 5 preset animations to a rigged model | `tripo-retarget` |
| `POST /v3/mesh/decimate` | Retopology (`v1.0`, `v2.0`, `v3.0`, `v4.0`) | `tripo-retopology` |
| `GET /v3/tasks/{task_id}` | Task status and outputs | |

### Texture and retopology versions

- Set `"texture_version": "S-v1.0-20261209"` on H and P text, image or multiview generation requests, keeping the geometry ID in `model`. On the [standalone texture route](https://developers.tripo3d.ai/en/docs/models-texture), use `"model": "S-v1.0-20261209"`. Omit `texture_quality` or set it to `standard`. The standard texture charge is 0.10 USD. With `pbr: true`, GLB includes base color, metallic-roughness and normal maps.
- Texture defaults to `v3.5-20260815`. Reference image de-lighting defaults to off when the version is omitted or `v3.0-20250812`. Explicit v3.5 and S enable it by default. Set `delight: false` to disable it.
- [Retopology](https://developers.tripo3d.ai/en/docs/mesh-decimate) defaults to `v2.0`. With `"model": "v4.0"`, omit `face_limit` for adaptive reduction or target 500–20,000 triangles (GLB) or 500–25,000 quads (`quad: true`, FBX). The v3.0 quad limit remains 10,000. Both versions accept `bake`, `part_names` and `smart_uv` at no extra charge.
- Upgrade both gateways to 1.3.0 or later for these options. See the [Tripo changelog](https://developers.tripo3d.ai/en/docs/changelog) and [pricing](https://developers.tripo3d.ai/en/pricing).

### H3.5 general availability and retired v2.5

- `v3.5-20261108` (H3.5) runs on all three generation endpoints. It takes `upscale` (true upscales a low-resolution input first; other models reject it), triangle `face_limit` up to 2,000,000 (5,000,000 with `geometry_quality: "detailed"`), and the other H Series options. It has no quad or smart low-poly output: `quad: true` or `smart_low_poly: true` is rejected before anything is sent to Tripo.
- `v2.5-20250123` is retired according to Tripo's model and changelog pages: since 2026-12-01 it returns HTTP 400 (code 2015) as a geometry model, as `texture_version` and as a texture `model`. Its text-to-3D page no longer lists it. The plugin keeps it so existing channels keep their model lists; such requests fail at submission and are not charged. Remove it from your channels; a later version will drop it.
- `texture_quality: "fast"` no longer needs `texture_version: "v3.5-20260815"`: Tripo runs it on texture v3.5 when `texture_version` (or the texture `model`) is omitted or `v3.0-20250812`.

On the processing endpoints the body's `model` is Tripo's version field (texture, rig or retopology version), as in Tripo's docs; the gateway bills those tasks under the gateway model in the table.

Request example:

```bash
curl https://your-gateway.example/v3/generation/text-to-model \
  -H "Authorization: Bearer $GATEWAY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model": "v3.1-20260211", "prompt": "a red panda wearing a scarf", "texture_quality": "detailed"}'
```

The reply is `{"code": 0, "data": {"task_id": "task_..."}}`. Poll `GET /v3/tasks/task_...` until `status` is `success`. The reply keeps Tripo's task object; `output.model_url` and `output.rendered_image_url` are gateway download addresses that keep working after Tripo's own links expire (about five minutes). On finished tasks `credits_consumed` and `cost_amount` (USD, with `currency`) are what the gateway billed, as Tripo reported them.

### Inputs

- Images (`input`, `inputs`, `texture_prompt.image`, `texture_prompt.images`, `style_image`) must be public `http(s)` URLs, given as a string or `{"url": ...}`. Tripo file tokens and inline data are rejected: a file token names a file in the gateway's own Tripo account.
- Multiview `inputs` takes Tripo's view-key form (`[{"front": url}, {"back": url}]`) or the positional form (`[front, left, back, right]`, `""` for a missing view).
- Model inputs of the processing endpoints are a public model URL or the gateway task id of an earlier task of this plugin. The gateway checks that the task belongs to the caller and sends Tripo's own id upstream. Retargeting takes the task id of a rigged model only.
- Fields not listed in Tripo's docs for that endpoint and model are rejected, as are `callback_url` / webhooks.

## Billing

The price table has two fields that carry the same charge: "Tripo USD cost unit price" (`usd`) and "Tripo credit unit price" (`credits`). Since 2026-12-01 Tripo shows prices and balances in USD at 1 credit = 0.01 USD, so `usd` is always `credits` x 0.01. Price every model by `usd`:

| Gateway model | Recommended expression (list price) | Example |
| --- | --- | --- |
| `v3.5-20261108` (H3.5) | `tier("base", u("usd") * 1)` | image to 3D with standard texture: 0.40 USD = 200000 quota |
| `v3.1-20260211`, `v3.0-20250812`, `v2.5-20250123` | `tier("base", u("usd") * 1)` | text to 3D with standard texture: 0.20 USD = 100000 quota |
| `P1-20260311` | `tier("base", u("usd") * 1)` | text to 3D with standard texture: 0.40 USD |
| `P2-20260801` | `tier("base", u("usd") * 1)` | image to 3D with standard texture: 1.10 USD |
| `tripo-splat` | `tier("base", u("usd") * 1)` | 0.30 USD |
| `tripo-texture` | `tier("base", u("usd") * 1)` | standard 0.10, HD 0.20, 8K 0.30 USD |
| `tripo-convert` | `tier("base", u("usd") * 1)` | basic 0.05, advanced 0.10 USD |
| `tripo-rig` | `tier("base", u("usd") * 1)` | 0.25 USD |
| `tripo-retarget` | `tier("base", u("usd") * 1)` | 0.10 USD per animation |
| `tripo-retopology` | `tier("base", u("usd") * 1)` | v1.0 0.10, v2.0 0.30, v3.0 and v4.0 0.35 (quad 0.40) USD |

Multiply by your margin, for example `tier("base", u("usd") * 1.2)` for 20 percent. Quota is USD x 500000. Expressions saved for earlier versions, `tier("base", u("credits") * 0.01)`, keep working and charge the same at list price.

- At submission the gateway reserves the price from Tripo's published price table (developers.tripo3d.ai/en/pricing).
  - H3.1, H3.0 and v2.5: base price 0.10 USD for text and 0.20 USD for image or multiview input, plus texture (+0.10), HD texture (+0.10), 8K texture (+0.20), HD geometry (+0.20), quad (+0.05), smart low-poly (+0.10) and parts (+0.20).
  - H3.5: base price 0.30 USD for every input type, plus texture (+0.10), HD texture (+0.10), 8K texture (+0.20), HD geometry (+0.15) and parts (+0.30). `upscale` carries no surcharge.
  - P1 and P2: base price by input type plus texture add-ons, as in Tripo's table.
  - The plugin always sends `texture` and `pbr` so the reservation matches what Tripo renders.
- When the task succeeds, it settles on what Tripo reports: `usd` on `cost_amount` (USD, two decimals) and `credits` on `credits_consumed`. When only one of them is present, the other follows at 1 credit = 0.01 USD. A missing or zero value keeps the reservation. On discounted accounts `credits_consumed` can be fractional while `cost_amount` is rounded to the cent, so the two fields can differ by up to half a cent per task.
- Failed and cancelled tasks are refunded; Tripo does not charge them either.
- Format conversion is billed at the advanced price when any of `quad`, `face_limit`, `flatten_bottom`, `flatten_bottom_threshold`, `texture_size`, `texture_format`, `pivot_to_center_bottom` or `scale_factor` has a non-default value, or when `scale_mode` / `scale_value` resize the model (everything except `scale_mode: "factor"` with `scale_value: 1`).
- Format conversion scaling: `scale_mode` is `factor` (multiply by `scale_value`), `height` or `longest_side` (target size in meters, e.g. `0.1` for 100 mm). Send `scale_mode` and `scale_value` together and never with the legacy `scale_factor`; `scale_value` must be a JSON number above 0. OBJ takes `factor` only; `height` / `longest_side` accept 0.001 to 10 m on STL and 3MF and 0.001 to 1000 m on GLTF, USDZ and FBX, and on FBX need `fbx_preset` `blender` (default) or `bake_scale`. Requests breaking these rules are rejected before anything is sent or charged.

## Outputs

A successful task lists up to two artifacts: `model` (the 3D file: GLB by default, FBX with quad output, the converted format, or `.splat`) and `preview` (the rendered image, when Tripo returns one). Downloads ask Tripo for a fresh link first and are served without the channel key.

## Through another New API gateway

A second gateway can sell Tripo through yours. Install this plugin, 1.2.0 or later, on both gateways:

- On the gateway that calls Tripo, set up the Task Plugin channel above.
- On the other gateway, create a **New API** channel (type 60). Its base URL is the first gateway's address and its key is a token from the first gateway. Pick `byaiden_tripo` under Upstream task plugins and add the Tripo models.

The outer gateway sends Tripo's own requests to the first gateway's `/byaiden_tripo/v3/...` paths with the token as a Bearer key and polls `/byaiden_tripo/v3/tasks/{task_id}` there. Processing tasks may reference an outer task id; the outer gateway passes on the first gateway's id. Models and previews download from the first gateway's `/v1/tasks/{task_id}/artifacts/{key}/content` with the token. Both gateways reserve the list price and settle on `cost_amount` and `credits_consumed`, which the first gateway's task reply carries, so the expressions above charge the same on both. A first gateway on 1.1.0 passes only `credits_consumed`; the outer gateway then settles `usd` at credits x 0.01. Against a first gateway older than 1.1.0 the outer gateway keeps the reserved list price.

## Limits

- Not offered: Tripo's image generation, multiview image generation, mesh segmentation and completion, standalone smart UV, rig check and model import, file uploads, and the account endpoints.
- Tripo task creation is not idempotent: a retried submission creates and charges a new task.
- Prompts are at most 1024 characters, negative prompts 255; face limits follow Tripo's per-model ranges.
