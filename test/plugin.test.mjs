// Runs the plugin's hooks the way the gateway calls them: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let fetchImpl = () => {
  throw new Error("utils.fetch is not available");
};
globalThis.utils = { fetch: (request) => fetchImpl(request) };

const plugin = await import("../plugin.js");
const { meta, native } = plugin;

const BASE = "https://openapi.tripo3d.ai";
const IMG = "https://example.com/cat.png";

const DECODERS = {
  "/v3/generation/text-to-model": "textToModel",
  "/v3/generation/image-to-model": "imageToModel",
  "/v3/generation/multiview-to-model": "multiviewToModel",
  "/v3/generation/image-to-splat": "imageToSplat",
  "/v3/models/texture": "textureModel",
  "/v3/models/convert": "convertModel",
  "/v3/animations/rig": "rigModel",
  "/v3/animations/retarget": "retargetAnimation",
  "/v3/mesh/decimate": "retopologize",
};

function decode(path, body) {
  return native[DECODERS[path]]({ method: "POST", path, params: {}, query: {}, requestHeaders: {}, body: { kind: "json", value: body } });
}

function driver(intent, extra) {
  return Object.assign(
    { requestBody: intent.requestBody, requestHeaders: {}, action: intent.action, model: intent.model, upstreamModel: intent.model, baseUrl: BASE, apiKey: "tripo-test", authHeader: "Bearer tripo-test", upstream: { kind: "vendor" }, config: {}, files: [], publicTaskId: "task_new" },
    extra || {},
  );
}

function credits(path, body) {
  return plugin.extractUsage(driver(decode(path, body))).credits;
}

function query(extra) {
  return Object.assign({ taskId: "uuid-1", publicTaskId: "task_pub", action: "text_to_model", model: "v3.1-20260211", upstreamModel: "v3.1-20260211", baseUrl: BASE, apiKey: "tripo-test", authHeader: "Bearer tripo-test", upstream: { kind: "vendor" }, config: {}, data: null, state: null }, extra || {});
}

function done(output, extra) {
  return { code: 0, data: Object.assign({ task_id: "uuid-1", type: "text_to_model", status: "success", progress: 100, output: output, credits_consumed: 20, created_at: "2026-11-12T00:00:00Z", completed_at: "2026-11-12T00:01:00Z" }, extra || {}) };
}

const SUCCESS = done({ model_url: "https://cdn.tripo3d.ai/out/model.glb?sig=1", rendered_image_url: "https://cdn.tripo3d.ai/out/preview.webp?sig=1" });

test("manifest follows the community rules", () => {
  assert.equal(meta.apiVersion, 1);
  assert.equal(meta.key, meta.author.name.toLowerCase() + "_tripo");
  assert.match(meta.key, /^[a-z0-9_]{1,30}$/);
  assert.ok(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8").includes("\nversion: " + meta.version + "\n"));
  assert.equal(meta.baseUrl, BASE);
  assert.equal(meta.author.url, "https://github.com/" + meta.author.name);
  assert.equal(meta.channelTypes, undefined);
  for (const example of meta.usageExamples) assert.deepEqual(Object.keys(example.facts), Object.keys(meta.usageSchema));
  assert.ok(!JSON.stringify(meta).includes("$"));
  for (const route of meta.routes) {
    if (route.type === "submit") assert.equal(typeof native[route.decode], "function", route.path);
    assert.equal(typeof native[route.render], "function", route.path);
    for (const model of route.models || []) assert.ok(meta.models.includes(model));
  }
});

test("meta is a plain JSON object literal", () => {
  const source = readFileSync(new URL("../plugin.js", import.meta.url), "utf8");
  const start = source.indexOf("export const meta = ") + "export const meta = ".length;
  const end = source.indexOf("\n};\n", start) + 2;
  const literal = source.slice(start, end).replace(/^\s*\/\/[^\n]*\n/gm, "");
  assert.deepEqual(JSON.parse(literal), JSON.parse(JSON.stringify(meta)));
});

test("text to model sends texture defaults and reserves the list price", () => {
  const intent = decode("/v3/generation/text-to-model", { model: "v3.1-20260211", prompt: " A red panda " });
  assert.equal(intent.model, "v3.1-20260211");
  assert.equal(intent.action, "text_to_model");
  assert.equal(intent.originTaskIds, undefined);
  const request = plugin.buildSubmitRequest(driver(intent));
  assert.equal(request.url, BASE + "/v3/generation/text-to-model");
  assert.equal(request.method, "POST");
  assert.equal(request.headers.Authorization, "Bearer tripo-test");
  assert.equal(request.action, "text_to_model");
  assert.deepEqual(request.body, { model: "v3.1-20260211", prompt: "A red panda", texture: true, pbr: true });
  assert.equal(new URL(request.url).host, new URL(meta.baseUrl).host);
  assert.deepEqual(plugin.extractUsage(driver(intent)), { credits: 20, usd: 0.2 });
  assert.equal(plugin.extractUsage(Object.assign(driver(intent), { usagePurpose: "billing_ratios" })), null);
});

test("a mapped channel model is sent upstream", () => {
  const intent = decode("/v3/generation/text-to-model", { model: "v3.1-20260211", prompt: "x" });
  const request = plugin.buildSubmitRequest(driver(intent, { upstreamModel: "v3.0-20250812" }));
  assert.equal(request.body.model, "v3.0-20250812");
});

test("generation prices follow series, input and add-ons", () => {
  const T = "/v3/generation/text-to-model";
  const I = "/v3/generation/image-to-model";
  const M = "/v3/generation/multiview-to-model";
  const views = [{ front: IMG }, { back: "https://example.com/b.png" }];
  assert.equal(credits(T, { model: "v3.1-20260211", prompt: "x", texture: false, pbr: false }), 10);
  assert.equal(credits(T, { model: "v3.1-20260211", prompt: "x", texture: false }), 20, "pbr defaults to true and forces texture");
  assert.equal(credits(I, { model: "v3.1-20260211", input: IMG }), 30);
  assert.equal(credits(I, { model: "v3.0-20250812", input: IMG, texture_quality: "detailed" }), 40);
  assert.equal(credits(I, { model: "v3.0-20250812", input: IMG, texture_quality: "extreme", geometry_quality: "detailed" }), 70);
  assert.equal(credits(M, { model: "v3.1-20260211", inputs: views, quad: true, smart_low_poly: true }), 45);
  assert.equal(credits(T, { model: "v3.1-20260211", prompt: "x", texture: false, pbr: false, generate_parts: true }), 30);
  assert.equal(credits(T, { model: "v3.1-20260211", prompt: "x", texture_version: "v3.5-20260815", texture_quality: "fast" }), 20);
  assert.equal(credits(T, { model: "P1-20260311", prompt: "x" }), 40);
  assert.equal(credits(I, { model: "P1-20260311", input: IMG, texture: false, pbr: false }), 40);
  assert.equal(credits(M, { model: "P2-20260801", inputs: views }), 110);
  assert.equal(credits(T, { model: "P2-20260801", prompt: "x", quad: true, texture_quality: "extreme" }), 130);
});

test("generation validation", () => {
  const T = "/v3/generation/text-to-model";
  const I = "/v3/generation/image-to-model";
  assert.throws(() => decode(T, { prompt: "x" }), /model is required/);
  assert.throws(() => decode(T, { model: "v9", prompt: "x" }), /not a Tripo 3D generation model/);
  assert.throws(() => decode(T, { model: "v3.1-20260211" }), /prompt must be a string/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x".repeat(1025) }), /at most 1024/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", negative_prompt: "y".repeat(256) }), /at most 255/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", seed: 1 }), /seed is not supported/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", callback_url: "https://a" }), /callback_url is not supported/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", input: IMG }), /input is not supported/);
  assert.throws(() => decode(T, { model: "P1-20260311", prompt: "x", quad: true }), /quad is not supported on P1/);
  assert.throws(() => decode(T, { model: "P2-20260801", prompt: "x", geometry_quality: "detailed" }), /geometry_quality is not supported on P2/);
  assert.throws(() => decode(T, { model: "v2.5-20250123", prompt: "x", geometry_quality: "detailed" }), /requires a v3 model/);
  assert.throws(() => decode(T, { model: "v2.5-20250123", prompt: "x", quad: true }), /requires a v3 model/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", generate_parts: true }), /texture false and pbr false/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", texture_quality: "fast", texture_version: "v2.5-20250123" }), /requires texture_version v3.5/);
  assert.throws(() => decode(T, { model: "v2.5-20250123", prompt: "x", texture_quality: "fast" }), /requires texture_version v3.5/);
  // Tripo runs fast on texture v3.5 when texture_version is omitted or v3.0.
  assert.equal(decode(T, { model: "v3.1-20260211", prompt: "x", texture_quality: "fast" }).requestBody.texture_quality, "fast");
  assert.equal(decode(T, { model: "v3.1-20260211", prompt: "x", texture_quality: "fast", texture_version: "v3.0-20250812" }).requestBody.texture_version, "v3.0-20250812");
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", texture_quality: "ultra" }), /texture_quality must be one of/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", texture: "yes" }), /texture must be true or false/);
  assert.throws(() => decode(T, { model: "P1-20260311", prompt: "x", face_limit: 30000 }), /face_limit must be an integer from 50 to 20000/);
  assert.throws(() => decode(T, { model: "P2-20260801", prompt: "x", quad: true, face_limit: 30000 }), /48 to 25000/);
  assert.throws(() => decode(T, { model: "v3.1-20260211", prompt: "x", smart_low_poly: true, face_limit: 100 }), /500 to 20000/);
  assert.throws(() => decode(I, { model: "v3.1-20260211", input: "data:image/png;base64,AAAA" }), /inline data is not supported/);
  assert.throws(() => decode(I, { model: "v3.1-20260211", input: { file_token: "file_abc" } }), /file tokens are not supported/);
  assert.throws(() => decode(I, { model: "v3.1-20260211", input: "file_abc" }), /http\(s\) URL/);
  assert.throws(() => decode(I, { model: "v3.1-20260211", input: IMG, negative_prompt: "x" }), /negative_prompt is not supported/);
  const ok = decode(T, { model: "v3.1-20260211", prompt: "x", face_limit: 2000000, geometry_quality: "DETAILED", export_orientation: "-y", compress: "geometry", model_seed: 7 });
  assert.equal(ok.requestBody.geometry_quality, "detailed");
  assert.equal(ok.requestBody.face_limit, 2000000);
});

test("image and multiview inputs", () => {
  const image = decode("/v3/generation/image-to-model", { model: "P2-20260801", input: { url: IMG }, enable_image_autofix: true, orientation: "align_image" });
  const request = plugin.buildSubmitRequest(driver(image));
  assert.equal(request.url, BASE + "/v3/generation/image-to-model");
  assert.deepEqual(request.body, { model: "P2-20260801", input: IMG, enable_image_autofix: true, texture: true, pbr: true, orientation: "align_image" });

  const M = "/v3/generation/multiview-to-model";
  const positional = decode(M, { model: "v3.1-20260211", inputs: [IMG, "", "https://example.com/back.png", null] });
  assert.deepEqual(positional.requestBody.inputs, [{ front: IMG }, { back: "https://example.com/back.png" }]);
  const keyed = decode(M, { model: "v3.1-20260211", inputs: [{ right: { url: "https://example.com/r.png" } }, { front: IMG }] });
  assert.deepEqual(plugin.buildSubmitRequest(driver(keyed)).body.inputs, [{ front: IMG }, { right: "https://example.com/r.png" }]);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [{ back: IMG }, { left: IMG }] }), /requires the front view/);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [{ front: IMG }] }), /at least 2 views/);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [IMG, IMG] }), /exactly 4 entries/);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [{ front: IMG }, IMG] }), /must not mix/);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [{ task_id: "abc" }] }), /task_id is not supported/);
  assert.throws(() => decode(M, { model: "v3.1-20260211", inputs: [{ front: IMG }, { front: IMG }] }), /front view twice/);
});

test("image to splat", () => {
  const intent = decode("/v3/generation/image-to-splat", { input: IMG, model_seed: 3 });
  assert.equal(intent.model, "tripo-splat");
  assert.equal(intent.originTaskIds, undefined);
  const request = plugin.buildSubmitRequest(driver(intent));
  assert.equal(request.url, BASE + "/v3/generation/image-to-splat");
  assert.deepEqual(request.body, { input: IMG, model_seed: 3 });
  assert.equal(plugin.extractUsage(driver(intent)).credits, 30);
  assert.throws(() => decode("/v3/generation/image-to-splat", { input: "task_1" }), /http\(s\) URL/);
});

test("S texture is opt-in and standard only on processing and both generation series", () => {
  const T = "/v3/generation/text-to-model";
  const I = "/v3/generation/image-to-model";
  const M = "/v3/generation/multiview-to-model";
  const version = "S-v1.0-20261209";
  const path = "/v3/models/texture";
  const views = [{ front: IMG }, { back: "https://example.com/b.png" }];
  for (const [route, input, price] of [
    [path, { input: "https://example.com/a.glb", model: version }, 10],
    [T, { model: "v3.5-20261108", prompt: "fish", texture_version: version }, 40],
    [I, { model: "P1-20260311", input: IMG, texture_version: version }, 50],
    [M, { model: "P2-20260801", inputs: views, texture_version: version }, 110],
  ]) {
    for (const options of [{}, { texture_quality: "standard", delight: false, pbr: true }]) {
      const ctx = driver(decode(route, { ...input, ...options }));
      const body = plugin.buildSubmitRequest(ctx).body;
      assert.equal(body[route === path ? "model" : "texture_version"], version);
      assert.equal(body.delight, options.delight);
      assert.deepEqual(plugin.extractUsage(ctx), { credits: price, usd: price / 100 });
      const middle = plugin.buildSubmitRequest({ ...ctx, upstream: { kind: "new_api" } });
      assert.deepEqual(plugin.buildSubmitRequest(driver(decode(route, middle.body))).body, body);
    }
    for (const texture_quality of ["fast", "detailed", "extreme"]) {
      assert.throws(() => decode(route, { ...input, texture_quality }), /standard/);
    }
  }
  assert.throws(() => decode(path, { input: IMG, texture_version: version }), /texture_version/);
  assert.equal(decode(path, { input: IMG, delight: true }).requestBody.delight, true);
  assert.equal(decode(path, { input: IMG, model: "v3.0-20250812" }).requestBody.version, "v3.0-20250812");
});

test("texture takes an earlier task and swaps in the Tripo task id", () => {
  const intent = decode("/v3/models/texture", { input: "task_model", model: "v3.5-20260815", texture_quality: "fast", delight: false, texture_prompt: { text: "worn leather", style_image: IMG } });
  assert.equal(intent.model, "tripo-texture");
  assert.deepEqual(intent.originTaskIds, ["task_model"]);
  const request = plugin.buildSubmitRequest(driver(intent, { originTasks: [{ taskId: "task_model", upstreamTaskId: "uuid-model", action: "text_to_model", status: "SUCCESS", data: null }] }));
  assert.equal(request.url, BASE + "/v3/models/texture");
  assert.deepEqual(request.body, { input: "uuid-model", model: "v3.5-20260815", texture_quality: "fast", texture_prompt: { text: "worn leather", style_image: { url: IMG } }, delight: false });
  assert.equal(plugin.extractUsage(driver(intent)).credits, 10);
  assert.throws(() => plugin.buildSubmitRequest(driver(intent)), /task task_model is not available/);
  assert.equal(credits("/v3/models/texture", { input: IMG, texture_quality: "detailed" }), 20);
  assert.equal(credits("/v3/models/texture", { input: IMG, texture_quality: "extreme" }), 30);
  const byURL = decode("/v3/models/texture", { input: "https://example.com/m.glb" });
  assert.equal(byURL.originTaskIds, undefined);
  assert.deepEqual(plugin.buildSubmitRequest(driver(byURL)).body, { input: "https://example.com/m.glb", model: "v3.5-20260815", delight: false, texture_quality: "standard" });
  assert.throws(() => decode("/v3/models/texture", { input: IMG, model: "v2.5-20250123", texture_quality: "fast" }), /requires model v3.5/);
  assert.equal(decode("/v3/models/texture", { input: IMG, texture_quality: "fast" }).requestBody.texture_quality, "fast");
  assert.throws(() => decode("/v3/models/texture", { input: IMG, texture_prompt: { text: "x", image: IMG } }), /exactly one of text, image or images/);
  assert.throws(() => decode("/v3/models/texture", { input: IMG, texture_prompt: { image: IMG, style_image: IMG } }), /style_image is only valid with text/);
  assert.throws(() => decode("/v3/models/texture", {}), /input must be a string/);
});

test("format conversion prices basic and advanced options", () => {
  const C = "/v3/models/convert";
  const intent = decode(C, { input: "task_model", format: "fbx", texture_packaging: "zip" });
  assert.equal(intent.model, "tripo-convert");
  assert.equal(intent.requestBody.format, "FBX");
  assert.equal(plugin.extractUsage(driver(intent)).credits, 5);
  assert.equal(credits(C, { input: IMG, format: "GLTF", texture_size: 4096, texture_format: "jpeg", scale_factor: 1 }), 5);
  assert.equal(credits(C, { input: IMG, format: "GLTF", texture_size: 2048 }), 10);
  assert.equal(credits(C, { input: IMG, format: "STL", face_limit: 10000 }), 10);
  assert.equal(credits(C, { input: IMG, format: "FBX", pivot_to_center_bottom: true }), 10);
  assert.throws(() => decode(C, { input: IMG }), /format is required/);
  assert.throws(() => decode(C, { input: IMG, format: "PLY" }), /format must be one of/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", texture_packaging: "zip" }), /only valid for FBX/);
  assert.throws(() => decode(C, { input: IMG, format: "FBX", force_symmetry: true }), /requires quad true/);
  assert.throws(() => decode(C, { input: IMG, format: "STL", export_vertex_colors: true }), /only valid for OBJ and GLTF/);
  assert.throws(() => decode(C, { input: IMG, format: "FBX", model: "v1" }), /model is not supported/);
});

test("format conversion forwards scale_mode and scale_value and prices a real resize as advanced", () => {
  const C = "/v3/models/convert";
  const basic = decode(C, { input: "task_model", format: "GLTF", scale_mode: "FACTOR", scale_value: 1 });
  assert.deepEqual(basic.requestBody, { type: "convert_model", input: "task_model", format: "GLTF", scale_mode: "factor", scale_value: 1 });
  assert.deepEqual(plugin.extractUsage(driver(basic)), { credits: 5, usd: 0.05 });
  const request = plugin.buildSubmitRequest(driver(basic, { originTasks: [{ taskId: "task_model", upstreamTaskId: "uuid-model" }] }));
  assert.equal(request.url, BASE + "/v3/models/convert");
  assert.deepEqual(request.body, { input: "uuid-model", format: "GLTF", scale_mode: "factor", scale_value: 1 });
  assert.deepEqual(plugin.extractUsage(driver(decode(C, { input: IMG, format: "STL", scale_mode: "longest_side", scale_value: 0.1 }))), { credits: 10, usd: 0.1 });
  assert.equal(credits(C, { input: IMG, format: "GLTF", scale_mode: "height", scale_value: 1 }), 10, "height 1 m is a resize");
  assert.equal(credits(C, { input: IMG, format: "OBJ", scale_mode: "factor", scale_value: 2 }), 10);
  assert.equal(credits(C, { input: IMG, format: "FBX", scale_mode: "height", scale_value: 1.8, fbx_preset: "bake_scale" }), 10);
  assert.equal(credits(C, { input: IMG, format: "FBX", scale_mode: "longest_side", scale_value: 1000 }), 10);
  const advanced = decode(C, { input: IMG, format: "3MF", scale_mode: "height", scale_value: 10 });
  assert.deepEqual(plugin.buildSubmitRequest(driver(advanced)).body, { input: IMG, format: "3MF", scale_mode: "height", scale_value: 10 });
  // The stored request is validated again by later hooks.
  assert.deepEqual(plugin.extractUsage(driver(advanced)), { credits: 10, usd: 0.1 });
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "factor" }), /must be sent together/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_value: 2 }), /must be sent together/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "factor", scale_value: 2, scale_factor: 2 }), /scale_factor cannot be combined/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "factor", scale_value: 1, scale_factor: 1 }), /scale_factor cannot be combined/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "width", scale_value: 1 }), /scale_mode must be one of factor, height, longest_side/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "height", scale_value: "0.2" }), /scale_value must be a number/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "factor", scale_value: 0 }), /greater than 0/);
  assert.throws(() => decode(C, { input: IMG, format: "GLTF", scale_mode: "factor", scale_value: -1 }), /scale_value must be a number of at least 0/);
  assert.throws(() => decode(C, { input: IMG, format: "OBJ", scale_mode: "height", scale_value: 0.2 }), /OBJ takes scale_mode factor only/);
  assert.throws(() => decode(C, { input: IMG, format: "STL", scale_mode: "longest_side", scale_value: 11 }), /0\.001 to 10 meters/);
  assert.throws(() => decode(C, { input: IMG, format: "3MF", scale_mode: "height", scale_value: 0.0005 }), /0\.001 to 10 meters/);
  assert.throws(() => decode(C, { input: IMG, format: "USDZ", scale_mode: "height", scale_value: 1001 }), /0\.001 to 1000 meters/);
  assert.throws(() => decode(C, { input: IMG, format: "FBX", scale_mode: "height", scale_value: 1, fbx_preset: "mixamo" }), /requires fbx_preset blender or bake_scale/);
  assert.equal(credits(C, { input: IMG, format: "FBX", scale_mode: "factor", scale_value: 1, fbx_preset: "mixamo" }), 5, "factor works with any preset");
});

test("rigging and retargeting", () => {
  const rig = decode("/v3/animations/rig", { input: "task_model", model: "v3.0-20260909", spec: "vrm", out_format: "FBX" });
  assert.equal(rig.model, "tripo-rig");
  const request = plugin.buildSubmitRequest(driver(rig, { originTasks: [{ taskId: "task_model", upstreamTaskId: "uuid-model" }] }));
  assert.deepEqual(request.body, { input: "uuid-model", model: "v3.0-20260909", spec: "vrm", out_format: "fbx" });
  assert.equal(plugin.extractUsage(driver(rig)).credits, 25);
  assert.equal(decode("/v3/animations/rig", { input: IMG }).requestBody.version, "v1.0-20240301");
  assert.throws(() => decode("/v3/animations/rig", { input: IMG, rig_type: "quadruped" }), /biped models only/);
  assert.throws(() => decode("/v3/animations/rig", { input: IMG, model: "v2.5-20260210", rig_type: "others" }), /requires model v3.0/);

  const R = "/v3/animations/retarget";
  const one = decode(R, { input: "task_rig", animation: "preset:walk", bake_animation: true });
  assert.equal(one.model, "tripo-retarget");
  assert.deepEqual(one.originTaskIds, ["task_rig"]);
  assert.equal(plugin.extractUsage(driver(one)).credits, 10);
  assert.deepEqual(plugin.buildSubmitRequest(driver(one, { originTasks: [{ taskId: "task_rig", upstreamTaskId: "uuid-rig" }] })).body, { input: "uuid-rig", animation: "preset:walk" });
  assert.equal(credits(R, { input: "task_rig", animations: ["preset:idle", "preset:walk", "preset:run"] }), 30);
  assert.throws(() => decode(R, { input: "https://example.com/m.glb", animation: "preset:walk" }), /task id of a rigged model/);
  assert.throws(() => decode(R, { input: "task_rig" }), /exactly one of animation or animations/);
  assert.throws(() => decode(R, { input: "task_rig", animation: "a", animations: ["b"] }), /exactly one of animation or animations/);
  assert.throws(() => decode(R, { input: "task_rig", animations: ["1", "2", "3", "4", "5", "6"] }), /1 to 5/);
});

test("v4.0 adaptive retopology and topology-specific limits survive both gateways", () => {
  const path = "/v3/mesh/decimate";
  const base = { input: "https://example.com/a.glb", model: "v4.0" };
  assert.equal(credits(path, base), 35);
  for (const [quad, max, price] of [[false, 20000, 35], [true, 25000, 40]]) {
    const input = { ...base, quad, smart_uv: true, part_names: ["body"], bake: false };
    for (const face_limit of [500, max]) {
      const body = { ...input, face_limit };
      const ctx = driver(decode(path, body));
      assert.deepEqual(plugin.extractUsage(ctx), { credits: price, usd: price / 100 });
      const middle = plugin.buildSubmitRequest({ ...ctx, upstream: { kind: "new_api" } });
      assert.deepEqual(middle.body, body);
      assert.deepEqual(plugin.buildSubmitRequest(driver(decode(path, middle.body))).body, body);
    }
    for (const face_limit of [499, max + 1, 500.5]) {
      assert.throws(() => decode(path, { ...input, face_limit }), /face_limit/);
    }
  }
});

test("retopology versions and quad pricing", () => {
  const D = "/v3/mesh/decimate";
  const intent = decode(D, { input: "task_model", face_limit: 5000 });
  assert.equal(intent.model, "tripo-retopology");
  assert.deepEqual(plugin.buildSubmitRequest(driver(intent, { originTasks: [{ taskId: "task_model", upstreamTaskId: "uuid-model" }] })).body, { input: "uuid-model", model: "v2.0", quad: false, face_limit: 5000 });
  assert.equal(plugin.extractUsage(driver(intent)).credits, 30);
  assert.equal(credits(D, { input: IMG, model: "v3.0", smart_uv: true }), 35);
  assert.equal(credits(D, { input: IMG, model: "v3.0", quad: true, face_limit: 5000 }), 40);
  assert.equal(credits(D, { input: IMG, model: "v1.0", face_limit: 3000 }), 10);
  assert.throws(() => decode(D, { input: IMG, smart_uv: true }), /smart_uv requires model v3.0/);
  assert.throws(() => decode(D, { input: IMG, model: "v3.0", quad: true, face_limit: 20000 }), /500 to 10000/);
  assert.throws(() => decode(D, { input: IMG, model: "v1.0", bake: true }), /v1.0 takes no bake/);
});

test("submit response keeps the Tripo task id", () => {
  const intent = decode("/v3/generation/text-to-model", { model: "v3.1-20260211", prompt: "x" });
  const body = { code: 0, data: { task_id: "uuid-1" } };
  assert.deepEqual(plugin.parseSubmitResponse(driver(intent), { statusCode: 200, headers: {}, body }), { taskId: "uuid-1", taskData: body });
  assert.throws(() => plugin.parseSubmitResponse(driver(intent), { statusCode: 200, headers: {}, body: { code: 0, data: {} } }), /did not return a task_id/);
  assert.throws(() => plugin.parseSubmitResponse(driver(intent), { statusCode: 200, headers: {}, body: { code: 2010, message: "no credit" } }), /no credit/);
  assert.deepEqual(native.taskCreated({}, { task_id: "task_pub", status: "SUBMITTED", data: body }), { code: 0, data: { task_id: "task_pub" } });
});

test("query maps Tripo statuses", () => {
  const request = plugin.buildQueryRequest(query());
  assert.equal(request.url, BASE + "/v3/tasks/uuid-1");
  assert.equal(request.headers.Authorization, "Bearer tripo-test");
  const parse = (data) => plugin.parseTaskResult(query(), { code: 0, data }, { status: 200, headers: {} });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "queued", progress: 0 }), { status: "QUEUED", progress: "0%" });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "running", progress: 42.4 }), { status: "IN_PROGRESS", progress: "42%" });
  assert.deepEqual(plugin.parseTaskResult(query(), SUCCESS, { status: 200, headers: {} }), { status: "SUCCESS", progress: "100%" });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "success", output: {} }), { status: "FAILURE", reason: "Tripo returned no output" });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "failed", error_code: 2008, error_message: "content policy" }), { status: "FAILURE", reason: "content policy (2008)" });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "cancelled" }), { status: "FAILURE", reason: "task cancelled" });
  assert.deepEqual(parse({ task_id: "uuid-1", status: "banned" }), { status: "FAILURE", reason: "task banned" });
  assert.equal(parse({ task_id: "uuid-1", status: "unknown" }).status, "UNKNOWN");
  assert.equal(plugin.parseTaskResult(query(), { code: 1000, message: "server" }, { status: 200, headers: {} }).status, "UNKNOWN");
  assert.equal(plugin.parseTaskResult(query(), "oops", { status: 200, headers: {} }).status, "UNKNOWN");
});

test("completion settles on credits_consumed when Tripo reports no USD cost", () => {
  assert.deepEqual(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, SUCCESS), { credits: 20, usd: 0.2 });
  assert.deepEqual(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, { credits_consumed: 17.5 })), { credits: 17.5, usd: 0.175 });
  assert.deepEqual(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, { credits_consumed: 33.33 })), { credits: 33.33, usd: 0.3333 });
  assert.equal(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, { credits_consumed: 0 })), null);
  assert.equal(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, { credits_consumed: undefined })), null);
  assert.equal(plugin.extractUsageOnComplete(query(), { status: "FAILURE" }, { code: 0, data: { status: "failed", credits_consumed: 20 } }), null);
  assert.deepEqual(plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, { credits_consumed: 5000 })), { credits: 200, usd: 2 });
});

test("completion settles usd on Tripo's cost_amount", () => {
  const settle = (extra) => plugin.extractUsageOnComplete(query(), { status: "SUCCESS" }, done(SUCCESS.data.output, extra));
  // The documented reply: both fields, 1 credit = 0.01 USD.
  assert.deepEqual(settle({ credits_consumed: 40, cost_amount: "0.40", currency: "USD" }), { credits: 40, usd: 0.4 });
  // Each fact keeps its own field, so a discounted count is not rounded into the other.
  assert.deepEqual(settle({ credits_consumed: 17.5, cost_amount: "0.18", currency: "USD" }), { credits: 17.5, usd: 0.18 });
  // Only the USD field: credits follow it.
  assert.deepEqual(settle({ credits_consumed: undefined, cost_amount: "0.30", currency: "USD" }), { credits: 30, usd: 0.3 });
  assert.deepEqual(settle({ credits_consumed: undefined, cost_amount: "0.30" }), { credits: 30, usd: 0.3 });
  // Another currency, malformed or zero amounts are ignored.
  assert.deepEqual(settle({ credits_consumed: 20, cost_amount: "0.30", currency: "EUR" }), { credits: 20, usd: 0.2 });
  assert.deepEqual(settle({ credits_consumed: 20, cost_amount: "abc", currency: "USD" }), { credits: 20, usd: 0.2 });
  assert.deepEqual(settle({ credits_consumed: 20, cost_amount: "-1", currency: "USD" }), { credits: 20, usd: 0.2 });
  assert.equal(settle({ credits_consumed: 0, cost_amount: "0.00", currency: "USD" }), null);
  assert.deepEqual(settle({ credits_consumed: undefined, cost_amount: "99.00", currency: "USD" }), { credits: 200, usd: 2 });
});

test("H3.5 runs on all three generation endpoints with its own prices", () => {
  const T = "/v3/generation/text-to-model";
  const I = "/v3/generation/image-to-model";
  const M = "/v3/generation/multiview-to-model";
  const H = "v3.5-20261108";
  const views = [{ front: IMG }, { back: "https://example.com/b.png" }];
  assert.ok(meta.models.includes(H));
  for (const path of [T, I, M]) assert.ok(meta.routes.find((route) => route.path === path).models.includes(H), path);
  assert.equal(credits(T, { model: H, prompt: "x", texture: false, pbr: false }), 30);
  assert.equal(credits(T, { model: H, prompt: "x" }), 40);
  assert.equal(credits(I, { model: H, input: IMG, texture: false, pbr: false }), 30);
  assert.equal(credits(I, { model: H, input: IMG }), 40);
  assert.equal(credits(M, { model: H, inputs: views, texture: false, pbr: false }), 30);
  assert.equal(credits(M, { model: H, inputs: views }), 40);
  assert.equal(credits(I, { model: H, input: IMG, texture_quality: "fast" }), 40);
  assert.equal(credits(I, { model: H, input: IMG, texture_quality: "detailed" }), 50);
  assert.equal(credits(I, { model: H, input: IMG, texture_quality: "extreme" }), 60);
  assert.equal(credits(I, { model: H, input: IMG, geometry_quality: "detailed" }), 55);
  assert.equal(credits(I, { model: H, input: IMG, geometry_quality: "detailed", texture_quality: "extreme" }), 75);
  assert.equal(credits(T, { model: H, prompt: "x", texture: false, pbr: false, generate_parts: true }), 60);
  assert.equal(credits(T, { model: H, prompt: "x", texture: false, pbr: false, generate_parts: true, geometry_quality: "detailed" }), 75);
  assert.equal(credits(T, { model: H, prompt: "x", upscale: true }), 40, "upscale has no surcharge");
  assert.deepEqual(plugin.extractUsage(driver(decode(I, { model: H, input: IMG }))), { credits: 40, usd: 0.4 });
  // H3.1 prices are unchanged.
  assert.equal(credits(I, { model: "v3.1-20260211", input: IMG, geometry_quality: "detailed" }), 50);
  assert.equal(credits(T, { model: "v3.1-20260211", prompt: "x", texture: false, pbr: false, generate_parts: true }), 30);
});

test("H3.5 refuses quad and smart low-poly before submit and takes upscale", () => {
  const T = "/v3/generation/text-to-model";
  const I = "/v3/generation/image-to-model";
  const H = "v3.5-20261108";
  assert.throws(() => decode(T, { model: H, prompt: "x", quad: true }), /quad is not available on v3\.5-20261108 \(H3\.5\)/);
  assert.throws(() => decode(I, { model: H, input: IMG, smart_low_poly: true }), /smart_low_poly is not available on v3\.5-20261108/);
  assert.throws(() => decode(T, { model: H, prompt: "x", quad: "yes" }), /quad must be true or false/);
  // false asks for nothing and is not sent.
  const off = decode(T, { model: H, prompt: "x", quad: false, smart_low_poly: false });
  assert.deepEqual(plugin.buildSubmitRequest(driver(off)).body, { model: H, prompt: "x", texture: true, pbr: true });
  // A stored request that carries quad (edited or replayed) is refused at submit too.
  assert.throws(() => plugin.buildSubmitRequest(driver({ requestBody: { type: "text_to_model", model: H, prompt: "x", quad: true, texture: true, pbr: true }, model: H, action: "text_to_model" })), /quad is not available/);
  assert.throws(() => plugin.extractUsage(driver({ requestBody: { type: "text_to_model", model: H, prompt: "x", smart_low_poly: true, texture: true, pbr: true }, model: H, action: "text_to_model" })), /smart_low_poly is not available/);

  const up = decode(I, { model: H, input: IMG, upscale: true, face_limit: 5000000, geometry_quality: "detailed" });
  assert.deepEqual(plugin.buildSubmitRequest(driver(up)).body, { model: H, input: IMG, upscale: true, texture: true, pbr: true, geometry_quality: "detailed", face_limit: 5000000 });
  assert.throws(() => decode(I, { model: H, input: IMG, upscale: "true" }), /upscale must be true or false/);
  assert.throws(() => decode(I, { model: "v3.1-20260211", input: IMG, upscale: true }), /upscale is not supported on v3\.1-20260211/);
  assert.throws(() => decode(I, { model: "P2-20260801", input: IMG, upscale: false }), /upscale is not supported on P2/);
  assert.equal(decode(I, { model: H, input: IMG, face_limit: 2000000 }).requestBody.face_limit, 2000000);
  assert.throws(() => decode(I, { model: H, input: IMG, face_limit: 2000001 }), /face_limit must be an integer from 1 to 2000000/);
  assert.throws(() => decode(I, { model: H, input: IMG, face_limit: 5000001, geometry_quality: "detailed" }), /from 1 to 5000000/);
  assert.throws(() => decode(T, { model: H, prompt: "x", generate_parts: true }), /generate_parts requires texture false/);
  assert.throws(() => decode(T, { model: H, prompt: "x", texture_quality: "fast", texture_version: "v2.5-20250123" }), /requires texture_version v3.5/);
});

test("artifacts are the model file and the preview image", () => {
  assert.deepEqual(plugin.listArtifacts({ taskId: "task_pub", status: "SUCCESS", action: "text_to_model", data: SUCCESS, producerVersion: "1.0.0" }), [
    { key: "model", type: "file", mimeType: "model/gltf-binary" },
    { key: "preview", type: "image", mimeType: "image/webp" },
  ]);
  assert.deepEqual(plugin.listArtifacts({ taskId: "t", status: "SUCCESS", action: "convert_model", data: done({ model_url: "https://cdn.tripo3d.ai/out/converted-model" }) }), [{ key: "model", type: "file" }]);
  assert.deepEqual(plugin.listArtifacts({ taskId: "t", status: "SUCCESS", action: "image_to_splat", data: done({ model_url: "https://cdn.tripo3d.ai/out/scene.splat" }) }), [{ key: "model", type: "file", mimeType: "application/octet-stream" }]);
  assert.deepEqual(plugin.listArtifacts({ taskId: "t", status: "IN_PROGRESS", action: "text_to_model", data: SUCCESS }), []);
});

test("content download asks Tripo for a fresh URL first", () => {
  const calls = [];
  fetchImpl = (request) => {
    calls.push(request);
    return { status: 200, headers: {}, body: done({ model_url: "https://cdn.tripo3d.ai/out/model.glb?sig=fresh", rendered_image_url: "https://cdn.tripo3d.ai/out/preview.webp?sig=fresh" }) };
  };
  const ctx = Object.assign(query(), { artifactKey: "model", data: SUCCESS, upstreamTaskId: "uuid-1", clientRequest: { method: "GET", headers: {} } });
  assert.deepEqual(plugin.buildContentRequest(ctx), { url: "https://cdn.tripo3d.ai/out/model.glb?sig=fresh", method: "GET", credentialless: true });
  assert.equal(calls[0].url, BASE + "/v3/tasks/uuid-1");
  assert.equal(calls[0].headers.Authorization, "Bearer tripo-test");

  fetchImpl = () => {
    throw new Error("network");
  };
  assert.equal(plugin.buildContentRequest(Object.assign({}, ctx, { artifactKey: "preview", clientRequest: { method: "HEAD", headers: {} } })).url, "https://cdn.tripo3d.ai/out/preview.webp?sig=1");
  assert.throws(() => plugin.buildContentRequest(Object.assign({}, ctx, { artifactKey: "video" })), /artifact_not_found/);
  fetchImpl = () => {
    throw new Error("utils.fetch is not available");
  };
});

test("query presenter keeps the billed credits and hides Tripo URLs", () => {
  const artifacts = { model: { key: "model", type: "file", url: "https://gw/model" }, preview: { key: "preview", type: "image", url: "https://gw/preview" } };
  const body = native.taskStatus({ artifacts }, { task_id: "task_pub", status: "SUCCESS", data: done(Object.assign({ normalize_scale: 1 }, SUCCESS.data.output)) });
  assert.equal(body.code, 0);
  assert.equal(body.data.task_id, "task_pub");
  assert.equal(body.data.status, "success");
  assert.equal(body.data.credits_consumed, 20);
  assert.equal(body.data.cost_amount, undefined);
  const withCost = native.taskStatus({ artifacts }, { task_id: "task_pub", status: "SUCCESS", data: done(SUCCESS.data.output, { cost_amount: "0.20", currency: "USD", files_expired: false }) });
  assert.equal(withCost.data.cost_amount, "0.20");
  assert.equal(withCost.data.currency, "USD");
  const running = native.taskStatus({ artifacts: {} }, { task_id: "task_pub", status: "IN_PROGRESS", data: { code: 0, data: { task_id: "uuid-1", status: "running", cost_amount: "0.20", currency: "USD" } } });
  assert.equal(running.data.cost_amount, undefined);
  assert.deepEqual(body.data.output, { normalize_scale: 1, model_url: "https://gw/model", rendered_image_url: "https://gw/preview" });
  assert.ok(!JSON.stringify(body).includes("cdn.tripo3d.ai"));

  const failed = native.taskStatus({ artifacts: {} }, { task_id: "task_pub", status: "FAILURE", fail_reason: "timed out", data: { code: 0, data: { task_id: "uuid-1", status: "running", progress: 50 } } });
  assert.equal(failed.data.status, "failed");
  assert.equal(failed.data.error_message, "timed out");
  assert.deepEqual(native.error({}, { code: "invalid_request", message: "bad", httpStatus: 400 }), { code: "invalid_request", status: "error", message: "bad" });
});

test("hooks do not mutate their arguments", () => {
  const source = { model: "v3.1-20260211", prompt: "x", texture_quality: "detailed" };
  const frozen = JSON.stringify(source);
  const intent = decode("/v3/generation/text-to-model", source);
  assert.equal(JSON.stringify(source), frozen);
  const ctx = driver(intent, { originTasks: [] });
  const before = JSON.stringify(ctx);
  plugin.buildSubmitRequest(ctx);
  plugin.extractUsage(ctx);
  assert.equal(JSON.stringify(ctx), before);
  const texture = decode("/v3/models/texture", { input: "task_model" });
  const tctx = driver(texture, { originTasks: [{ taskId: "task_model", upstreamTaskId: "uuid-model" }] });
  const tbefore = JSON.stringify(tctx);
  plugin.buildSubmitRequest(tctx);
  assert.equal(JSON.stringify(tctx), tbefore);
  const data = JSON.stringify(SUCCESS);
  plugin.parseTaskResult(query(), SUCCESS, { status: 200, headers: {} });
  plugin.listArtifacts({ status: "SUCCESS", data: SUCCESS });
  native.taskStatus({ artifacts: {} }, { task_id: "x", status: "SUCCESS", data: SUCCESS });
  assert.equal(JSON.stringify(SUCCESS), data);
});

test("every usage example matches a request the plugin prices the same", () => {
  const cases = [
    ["/v3/generation/image-to-model", { model: "v3.5-20261108", input: IMG }],
    ["/v3/generation/text-to-model", { model: "v3.5-20261108", prompt: "x", texture: false, pbr: false, generate_parts: true, geometry_quality: "detailed" }],
    ["/v3/generation/text-to-model", { model: "v3.1-20260211", prompt: "x" }],
    ["/v3/generation/image-to-model", { model: "v3.1-20260211", input: IMG, texture_quality: "detailed" }],
    ["/v3/generation/image-to-model", { model: "v3.1-20260211", input: IMG, texture_quality: "detailed", geometry_quality: "detailed" }],
    ["/v3/generation/text-to-model", { model: "P1-20260311", prompt: "x" }],
    ["/v3/generation/image-to-model", { model: "P2-20260801", input: IMG }],
    ["/v3/generation/image-to-splat", { input: IMG }],
    ["/v3/models/texture", { input: IMG }],
    ["/v3/models/convert", { input: IMG, format: "FBX" }],
    ["/v3/animations/rig", { input: IMG }],
    ["/v3/animations/retarget", { input: "task_rig", animations: ["a", "b", "c"] }],
    ["/v3/mesh/decimate", { input: IMG, model: "v3.0", quad: true }],
  ];
  assert.equal(cases.length, meta.usageExamples.length);
  cases.forEach(([path, body], index) => assert.deepEqual(plugin.extractUsage(driver(decode(path, body))), meta.usageExamples[index].facts, meta.usageExamples[index].label));
  for (const example of meta.usageExamples) assert.equal(example.facts.usd, Math.round(example.facts.credits) / 100, example.label);
});

test("through another New API gateway requests go under the plugin key with a Bearer token", () => {
  assert.deepEqual(meta.upstreams, ["vendor", "new_api"]);
  const gw = { baseUrl: "https://up.example/", apiKey: "sk-up", authHeader: "Bearer sk-up", upstream: { kind: "new_api" } };
  const intent = decode("/v3/generation/text-to-model", { model: "v3.1-20260211", prompt: "chair" });
  const ctx = Object.freeze(driver(intent, gw));
  const request = plugin.buildSubmitRequest(ctx);
  assert.equal(request.url, "https://up.example/" + meta.key + "/v3/generation/text-to-model");
  assert.deepEqual(request.headers, { "Content-Type": "application/json", Accept: "application/json", Authorization: "Bearer sk-up" });
  assert.deepEqual(request.body, { model: "v3.1-20260211", prompt: "chair", texture: true, pbr: true });
  assert.deepEqual(plugin.extractUsage(ctx), { credits: 20, usd: 0.2 });
  // Every native route of the plugin is served there under /{key}.
  for (const path of Object.keys(DECODERS)) assert.ok(meta.routes.some((route) => route.path === path && route.type === "submit"), path);
  assert.ok(meta.routes.some((route) => route.path === "/v3/tasks/:task_id" && route.type === "query"));

  // The other gateway's presenter: its own task id in place of Tripo's.
  const created = native.taskCreated({}, { task_id: "task_up1" });
  assert.deepEqual(plugin.parseSubmitResponse(ctx, { status: 200, body: created }), { taskId: "task_up1", taskData: created });
  const q = query({ taskId: "task_up1", baseUrl: "https://up.example", apiKey: "sk-up", upstream: { kind: "new_api" } });
  assert.deepEqual(plugin.buildQueryRequest(q), { url: "https://up.example/" + meta.key + "/v3/tasks/task_up1", method: "GET", headers: { Accept: "application/json", Authorization: "Bearer sk-up" } });
});

test("through another New API gateway a finished task settles and downloads there", () => {
  const artifacts = {
    model: { key: "model", type: "file", url: "https://up.example/v1/tasks/task_up1/artifacts/model/content?access=a" },
    preview: { key: "preview", type: "image", url: "https://up.example/v1/tasks/task_up1/artifacts/preview/content?access=b" },
  };
  const upstreamReply = native.taskStatus({ artifacts }, { task_id: "task_up1", status: "SUCCESS", data: done(SUCCESS.data.output, { credits_consumed: 17 }) });
  assert.equal(upstreamReply.data.task_id, "task_up1");
  assert.equal(upstreamReply.data.credits_consumed, 17);
  const q = query({ taskId: "task_up1", baseUrl: "https://up.example", apiKey: "sk-up", upstream: { kind: "new_api" } });
  assert.deepEqual(plugin.parseTaskResult(q, upstreamReply), { status: "SUCCESS", progress: "100%" });
  assert.deepEqual(plugin.extractUsageOnComplete(q, { status: "SUCCESS" }, upstreamReply), { credits: 17, usd: 0.17 });
  // A first gateway of 1.2.0 passes Tripo's USD cost on as well.
  const usdReply = native.taskStatus({ artifacts }, { task_id: "task_up1", status: "SUCCESS", data: done(SUCCESS.data.output, { credits_consumed: 17.5, cost_amount: "0.18", currency: "USD" }) });
  assert.equal(usdReply.data.cost_amount, "0.18");
  assert.equal(usdReply.data.currency, "USD");
  assert.deepEqual(plugin.extractUsageOnComplete(q, { status: "SUCCESS" }, usdReply), { credits: 17.5, usd: 0.18 });
  const task = { status: "SUCCESS", data: upstreamReply };
  assert.deepEqual(plugin.listArtifacts(task).map((a) => a.key), ["model", "preview"]);
  fetchImpl = () => {
    throw new Error("no fetch through a gateway");
  };
  const content = plugin.buildContentRequest(Object.assign({}, q, { artifactKey: "model", data: upstreamReply, upstreamTaskId: "task_up1", clientRequest: { method: "GET" } }));
  assert.deepEqual(content, { url: "https://up.example/v1/tasks/task_up1/artifacts/model/content", method: "GET", headers: { Authorization: "Bearer sk-up" } });
  assert.equal(plugin.buildContentRequest(Object.assign({}, q, { artifactKey: "preview", data: upstreamReply, upstreamTaskId: "task_up1", clientRequest: { method: "HEAD" } })).method, "HEAD");
  assert.throws(() => plugin.buildContentRequest(Object.assign({}, q, { artifactKey: "other", data: upstreamReply, upstreamTaskId: "task_up1", clientRequest: { method: "GET" } })), /artifact_not_found/);
  // Running and failed replies of the other gateway.
  const running = native.taskStatus({ artifacts: {} }, { task_id: "task_up1", status: "IN_PROGRESS", data: { code: 0, data: { task_id: "uuid-1", status: "running", progress: 40 } } });
  assert.deepEqual(plugin.parseTaskResult(q, running), { status: "IN_PROGRESS", progress: "40%" });
  const failed = native.taskStatus({ artifacts: {} }, { task_id: "task_up1", status: "FAILURE", fail_reason: "timed out", data: { code: 0, data: { task_id: "uuid-1", status: "running" } } });
  assert.deepEqual(plugin.parseTaskResult(q, failed), { status: "FAILURE", reason: "timed out" });
  // A first gateway older than 1.1.0 sends no credits_consumed: the reservation stands.
  const old = { code: 0, data: { task_id: "task_up1", status: "success", output: { model_url: artifacts.model.url } } };
  assert.equal(plugin.extractUsageOnComplete(q, { status: "SUCCESS" }, old), null);
  fetchImpl = () => {
    throw new Error("utils.fetch is not available");
  };
});

test("through another New API gateway a follow-up task names the other gateway's task id", () => {
  const intent = decode("/v3/models/texture", { input: "task_outer1" });
  assert.deepEqual(intent.originTaskIds, ["task_outer1"]);
  const request = plugin.buildSubmitRequest(driver(intent, { baseUrl: "https://up.example", apiKey: "sk-up", upstream: { kind: "new_api" }, originTasks: [{ taskId: "task_outer1", upstreamTaskId: "task_up1" }] }));
  assert.equal(request.url, "https://up.example/" + meta.key + "/v3/models/texture");
  assert.equal(request.body.input, "task_up1");
});

test("the plugin key copy matches the manifest", () => {
  const source = readFileSync(new URL("../plugin.js", import.meta.url), "utf8");
  const rest = source.slice(source.indexOf("\n};\n", source.indexOf("export const meta = {")));
  assert.doesNotMatch(rest, /(^|[^A-Za-z0-9_$.])meta([^A-Za-z0-9_$]|$)/m);
  assert.ok(rest.includes("const PLUGIN_KEY = " + JSON.stringify(meta.key) + ";"));
});
