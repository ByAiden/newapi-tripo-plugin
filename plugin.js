// Tripo API v3 (developers.tripo3d.ai): 3D models from text, an image or
// multiview images on the H Series (H3.5, v3.1, v3.0, v2.5) and P
// Series (P1, P2),
// Gaussian splats from an image, and the model processing steps texture,
// format conversion, auto rigging, animation retargeting and retopology.
// Each operation is one POST to its own v3 endpoint, polled at
// GET /v3/tasks/{task_id}.
// v2.5-20250123 was retired by Tripo on 2026-12-01 (HTTP 400, code 2015); it
// stays listed so existing channels keep their model list.
const H35_MODEL = "v3.5-20261108";
const RETIRED_V25 = "v2.5-20250123";
const H_MODELS = [H35_MODEL, "v3.1-20260211", "v3.0-20250812", RETIRED_V25];
const P_MODELS = ["P1-20260311", "P2-20260801"];
const GENERATION_MODELS = H_MODELS.concat(P_MODELS);

// Operations are named by the task type Tripo reports for them. The
// generation operations are billed under their geometry model; the others
// under one gateway model each.
const GENERATION_TYPES = ["text_to_model", "image_to_model", "multiview_to_model"];
const OPERATION_MODELS = {
  image_to_splat: "tripo-splat",
  texture_model: "tripo-texture",
  convert_model: "tripo-convert",
  animate_rig: "tripo-rig",
  animate_retarget: "tripo-retarget",
  highpoly_to_lowpoly: "tripo-retopology",
};
const PATHS = {
  text_to_model: "/v3/generation/text-to-model",
  image_to_model: "/v3/generation/image-to-model",
  multiview_to_model: "/v3/generation/multiview-to-model",
  image_to_splat: "/v3/generation/image-to-splat",
  texture_model: "/v3/models/texture",
  convert_model: "/v3/models/convert",
  animate_rig: "/v3/animations/rig",
  animate_retarget: "/v3/animations/retarget",
  highpoly_to_lowpoly: "/v3/mesh/decimate",
};
const ALL_MODELS = GENERATION_MODELS.concat(Object.keys(OPERATION_MODELS).map(function (type) {
  return OPERATION_MODELS[type];
}));

const MAX_PROMPT_LENGTH = 1024;
const MAX_NEGATIVE_PROMPT_LENGTH = 255;
const MAX_TEXTURE_PROMPT_LENGTH = 1024;
const MAX_ANIMATIONS = 5;
const VIEWS = ["front", "left", "back", "right"];
const TEXTURE_QUALITIES = ["fast", "standard", "detailed", "extreme"];
const DEFAULT_TEXTURE_VERSION = "v3.5-20260815";
const S_TEXTURE_VERSION = "S-v1.0-20261209";
const TEXTURE_VERSIONS = [DEFAULT_TEXTURE_VERSION, S_TEXTURE_VERSION, "v3.0-20250812", RETIRED_V25];
const ORIENTATIONS = ["+x", "-x", "-y", "+y"];
const CONVERT_FORMATS = ["GLTF", "FBX", "USDZ", "OBJ", "STL", "3MF"];
const TEXTURE_FORMATS = ["JPEG", "PNG", "WEBP", "BMP", "DPX", "HDR", "OPEN_EXR", "TARGA", "TIFF"];
const FBX_PRESETS = ["blender", "3dsmax", "mixamo", "bake_scale"];
const SCALE_MODES = ["factor", "height", "longest_side"];
const RIG_MODELS = ["v1.0-20240301", "v2.5-20260210", "v3.0-20260909"];
const RIG_TYPES = ["biped", "quadruped", "hexapod", "octopod", "avian", "serpentine", "aquatic", "others"];
const RIG_SPECS = ["tripo", "mixamo", "actorcore", "unity", "unreal", "vrm"];
const RETOPOLOGY_MODELS = ["v4.0", "v3.0", "v2.0", "v1.0"];
const DEFAULT_RETOPOLOGY_MODEL = "v2.0";
// The highest face_limit each geometry model takes (Ultra mode on v3.x).
const MAX_FACES = { "v3.1-20260211": 2000000, "v3.0-20250812": 2000000, "v2.5-20250123": 500000 };
// H3.5 triangle caps by geometry_quality; it has no quad output.
const H35_MAX_FACES = { standard: 2000000, detailed: 5000000 };
const MAX_QUAD_FACES = 150000;

// Tripo's published list prices in credits (developers.tripo3d.ai/en/pricing;
// Tripo now shows them in USD at 1 credit = 0.01 USD). They reserve a task's
// charge; a finished task settles on the cost Tripo reports.
const BASE_CREDITS = {
  H: { text_to_model: 10, image_to_model: 20, multiview_to_model: 20 },
  // H3.5 pricing: one base price for all three inputs.
  "v3.5-20261108": { text_to_model: 30, image_to_model: 30, multiview_to_model: 30 },
  "P1-20260311": { text_to_model: 30, image_to_model: 40, multiview_to_model: 40 },
  "P2-20260801": { text_to_model: 100, image_to_model: 100, multiview_to_model: 100 },
};
const TEXTURE_CREDITS = 10;
const TEXTURE_QUALITY_CREDITS = { fast: 0, standard: 0, detailed: 10, extreme: 20 };
const GEOMETRY_DETAILED_CREDITS = 20;
const H35_GEOMETRY_DETAILED_CREDITS = 15;
const QUAD_CREDITS = 5;
const SMART_LOW_POLY_CREDITS = 10;
const GENERATE_PARTS_CREDITS = 20;
const H35_GENERATE_PARTS_CREDITS = 30;
const SPLAT_CREDITS = 30;
const RETEXTURE_CREDITS = { fast: 10, standard: 10, detailed: 20, extreme: 30 };
const CONVERT_CREDITS = { basic: 5, advanced: 10 };
const RIG_CREDITS = 25;
const RETARGET_CREDITS_PER_ANIMATION = 10;
const RETOPOLOGY_CREDITS = { "v4.0": [35, 40], "v3.0": [35, 40], "v2.0": [30, 30], "v1.0": [10, 10] };
// No published price exceeds this: a P2 multiview model with 8K texture is 130.
const MAX_CREDITS = 200;
const USD_PER_CREDIT = 0.01;
const MAX_USD = MAX_CREDITS * USD_PER_CREDIT;

export const meta = {
  "apiVersion": 1,
  "key": "byaiden_tripo",
  "name": "Tripo",
  "icon": "Tripo.Color",
  "description": {
    "en": "Tripo 3D generation (text, image and multiview to 3D on the H and P Series, image to Gaussian splat) and model processing (texture, format conversion, auto rigging, animation retargeting, retopology)",
    "zh": "Tripo 3D 生成（H 与 P 系列的文生 3D、图生 3D、多视图生 3D，图生高斯泼溅）与模型处理（重新贴图、格式转换、自动绑骨、动画重定向、重拓扑）"
  },
  "version": "1.3.0",
  "author": {
    "name": "ByAiden",
    "url": "https://github.com/ByAiden"
  },
  "website": "https://developers.tripo3d.ai/",
  "baseUrl": "https://openapi.tripo3d.ai",
  "models": [
    "v3.5-20261108",
    "v3.1-20260211",
    "v3.0-20250812",
    "v2.5-20250123",
    "P1-20260311",
    "P2-20260801",
    "tripo-splat",
    "tripo-texture",
    "tripo-convert",
    "tripo-rig",
    "tripo-retarget",
    "tripo-retopology"
  ],
  "fetchMode": "per_task",
  "upstreams": [
    "vendor",
    "new_api"
  ],
  "usageSchema": {
    "credits": {
      "type": "number",
      "unit": "credit",
      "description": {
        "en": "Tripo credit unit price",
        "zh": "Tripo 积分单价"
      }
    },
    "usd": {
      "type": "number",
      "unit": "credit",
      "description": {
        "en": "Tripo USD cost unit price",
        "zh": "Tripo 美元费用单价"
      }
    }
  },
  "usageExamples": [
    {
      "label": "H3.5 image to 3D, standard texture",
      "facts": {
        "credits": 40,
        "usd": 0.4
      }
    },
    {
      "label": "H3.5 text to 3D, parts and HD geometry",
      "facts": {
        "credits": 75,
        "usd": 0.75
      }
    },
    {
      "label": "v3.1 text to 3D, standard texture",
      "facts": {
        "credits": 20,
        "usd": 0.2
      }
    },
    {
      "label": "v3.1 image to 3D, HD texture",
      "facts": {
        "credits": 40,
        "usd": 0.4
      }
    },
    {
      "label": "v3.1 image to 3D, HD texture and HD geometry",
      "facts": {
        "credits": 60,
        "usd": 0.6
      }
    },
    {
      "label": "P1 text to 3D, standard texture",
      "facts": {
        "credits": 40,
        "usd": 0.4
      }
    },
    {
      "label": "P2 image to 3D, standard texture",
      "facts": {
        "credits": 110,
        "usd": 1.1
      }
    },
    {
      "label": "image to Gaussian splat",
      "facts": {
        "credits": 30,
        "usd": 0.3
      }
    },
    {
      "label": "texture, standard",
      "facts": {
        "credits": 10,
        "usd": 0.1
      }
    },
    {
      "label": "format conversion, basic",
      "facts": {
        "credits": 5,
        "usd": 0.05
      }
    },
    {
      "label": "auto rig",
      "facts": {
        "credits": 25,
        "usd": 0.25
      }
    },
    {
      "label": "retarget, 3 animations",
      "facts": {
        "credits": 30,
        "usd": 0.3
      }
    },
    {
      "label": "retopology v3.0, quad",
      "facts": {
        "credits": 40,
        "usd": 0.4
      }
    }
  ],
  "routes": [
    {
      "method": "POST",
      "path": "/v3/generation/text-to-model",
      "type": "submit",
      "decode": "textToModel",
      "render": "taskCreated",
      "models": [
        "v3.5-20261108",
        "v3.1-20260211",
        "v3.0-20250812",
        "v2.5-20250123",
        "P1-20260311",
        "P2-20260801"
      ]
    },
    {
      "method": "POST",
      "path": "/v3/generation/image-to-model",
      "type": "submit",
      "decode": "imageToModel",
      "render": "taskCreated",
      "models": [
        "v3.5-20261108",
        "v3.1-20260211",
        "v3.0-20250812",
        "v2.5-20250123",
        "P1-20260311",
        "P2-20260801"
      ]
    },
    {
      "method": "POST",
      "path": "/v3/generation/multiview-to-model",
      "type": "submit",
      "decode": "multiviewToModel",
      "render": "taskCreated",
      "models": [
        "v3.5-20261108",
        "v3.1-20260211",
        "v3.0-20250812",
        "v2.5-20250123",
        "P1-20260311",
        "P2-20260801"
      ]
    },
    {
      "method": "POST",
      "path": "/v3/generation/image-to-splat",
      "type": "submit",
      "decode": "imageToSplat",
      "render": "taskCreated"
    },
    {
      "method": "POST",
      "path": "/v3/models/texture",
      "type": "submit",
      "decode": "textureModel",
      "render": "taskCreated"
    },
    {
      "method": "POST",
      "path": "/v3/models/convert",
      "type": "submit",
      "decode": "convertModel",
      "render": "taskCreated"
    },
    {
      "method": "POST",
      "path": "/v3/animations/rig",
      "type": "submit",
      "decode": "rigModel",
      "render": "taskCreated"
    },
    {
      "method": "POST",
      "path": "/v3/animations/retarget",
      "type": "submit",
      "decode": "retargetAnimation",
      "render": "taskCreated"
    },
    {
      "method": "POST",
      "path": "/v3/mesh/decimate",
      "type": "submit",
      "decode": "retopologize",
      "render": "taskCreated"
    },
    {
      "method": "GET",
      "path": "/v3/tasks/:task_id",
      "type": "query",
      "taskIdParam": "task_id",
      "render": "taskStatus"
    }
  ]
};

// The gateway reads the manifest statically, so the code below uses this copy of its key.
const PLUGIN_KEY = "byaiden_tripo";

function trimmed(value) {
  return String(value === undefined || value === null ? "" : value).trim();
}

function plainObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

function present(value) {
  return value !== undefined && value !== null;
}

function isHModel(model) {
  return H_MODELS.includes(model);
}

function isGenerationType(type) {
  return GENERATION_TYPES.includes(type);
}

function isURL(value) {
  return /^https?:\/\/\S+$/i.test(value);
}

function optionalBoolean(value, name) {
  if (!present(value)) return undefined;
  if (typeof value !== "boolean") throw new Error(name + " must be true or false");
  return value;
}

function optionalInteger(value, name, min, max) {
  if (!present(value)) return undefined;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || (max !== null && value > max))
    throw new Error(name + " must be an integer from " + min + (max !== null ? " to " + max : ""));
  return value;
}

function optionalNumber(value, name, min) {
  if (!present(value)) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value < min) throw new Error(name + " must be a number of at least " + min);
  return value;
}

function text(value, name, max) {
  if (typeof value !== "string") throw new Error(name + " must be a string");
  const out = value.trim();
  if (!out) throw new Error(name + " must not be empty");
  if (out.length > max) throw new Error(name + " must be at most " + max + " characters");
  return out;
}

// Enum values keep Tripo's spelling; matching ignores case.
function enumValue(value, name, allowed) {
  const wanted = trimmed(value).toLowerCase();
  for (const option of allowed) {
    if (option.toLowerCase() === wanted) return option;
  }
  throw new Error(name + " must be one of " + allowed.join(", "));
}

function rejectUnknown(source, allowed) {
  for (const key of Object.keys(source)) {
    if (key === "callback_url" || key === "webhook_url") throw new Error(key + " is not supported; query the task instead");
    if (!allowed.includes(key)) throw new Error(key + " is not supported");
  }
}

// A public image URL. Tripo file tokens name files in the gateway's own
// Tripo account, which callers must not reach, and the v3 API takes no
// inline data.
function imageURL(value, name) {
  const object = plainObject(value);
  if (object) {
    if (present(object.file_token) || present(object.object)) throw new Error(name + " takes a public URL; file tokens are not supported");
    const keys = Object.keys(object);
    if (keys.length !== 1 || keys[0] !== "url") throw new Error(name + " must be a URL or {url}");
    value = object.url;
  }
  const url = trimmed(value);
  if (!url) throw new Error(name + " must not be empty");
  if (/^data:/i.test(url)) throw new Error(name + " must be a public URL; inline data is not supported");
  if (!isURL(url)) throw new Error(name + " must be an http(s) URL");
  return url;
}

// A model source: a public model URL or the gateway id of an earlier task of
// this plugin. The gateway checks the task belongs to the caller before the
// driver swaps in Tripo's task id.
function modelInput(value, name, allowURL) {
  if (typeof value !== "string") throw new Error(name + " must be a string");
  const input = value.trim();
  if (!input) throw new Error(name + " is required");
  if (/^data:/i.test(input)) throw new Error(name + " must be a public URL or a task id; inline data is not supported");
  if (isURL(input)) {
    if (!allowURL) throw new Error(name + " must be the task id of a rigged model");
    return { input: input, taskId: "" };
  }
  if (/\s/.test(input)) throw new Error(name + " must be a public URL or a task id");
  return { input: input, taskId: input };
}

// Multiview images as Tripo's view-key array ([{front: url}, ...]) or its
// positional form ([front, left, back, right], "" or null for a missing
// view). Both become the view-key form; front and at least one more view are
// required.
function viewImages(value, name) {
  if (!Array.isArray(value) || !value.length) throw new Error(name + " must be a non-empty array");
  const views = {};
  const positional = value.every(function (item) {
    return !plainObject(item);
  });
  if (positional) {
    if (value.length !== 4) throw new Error(name + " in positional form holds exactly 4 entries: front, left, back, right");
    value.forEach(function (item, index) {
      if (item === null || item === "") return;
      views[VIEWS[index]] = imageURL(item, name + "[" + index + "]");
    });
  } else {
    value.forEach(function (item, index) {
      const object = plainObject(item);
      if (!object) throw new Error(name + " must not mix view-key objects and positional entries");
      if (present(object.task_id)) throw new Error(name + "[" + index + "].task_id is not supported; pass image URLs");
      const keys = Object.keys(object);
      if (keys.length !== 1 || !VIEWS.includes(keys[0])) throw new Error(name + "[" + index + "] must have exactly one key of " + VIEWS.join(", "));
      if (views[keys[0]]) throw new Error(name + " names the " + keys[0] + " view twice");
      views[keys[0]] = imageURL(object[keys[0]], name + "[" + index + "]." + keys[0]);
    });
  }
  if (!views.front) throw new Error(name + " requires the front view");
  const out = VIEWS.filter(function (view) {
    return views[view];
  }).map(function (view) {
    const entry = {};
    entry[view] = views[view];
    return entry;
  });
  if (out.length < 2) throw new Error(name + " requires at least 2 views");
  return out;
}

function checkFaceLimit(body, model) {
  if (!present(body.face_limit)) return;
  let min = 1;
  let max;
  if (body.smart_low_poly) {
    min = 500;
    max = body.quad ? 10000 : 20000;
  } else if (model === "P1-20260311") {
    min = 50;
    max = 20000;
  } else if (model === "P2-20260801") {
    min = 48;
    max = body.quad ? 25000 : 50000;
  } else if (model === H35_MODEL) {
    max = H35_MAX_FACES[body.geometry_quality === "detailed" ? "detailed" : "standard"];
  } else max = body.quad ? MAX_QUAD_FACES : MAX_FACES[model];
  optionalInteger(body.face_limit, "face_limit", min, max);
}

// The H and P Series generation options. texture and pbr are always sent so
// the reserved price matches what Tripo renders even if its defaults change.
function generationRequest(source, type, model) {
  const fields = ["model", "model_seed", "face_limit", "texture", "pbr", "texture_seed", "texture_quality", "texture_version", "delight", "auto_size", "export_uv", "export_orientation"];
  if (type === "text_to_model") fields.push("prompt", "negative_prompt", "image_seed");
  else fields.push("texture_alignment", "orientation", type === "image_to_model" ? "input" : "inputs");
  if (type === "image_to_model") fields.push("enable_image_autofix");
  if (isHModel(model)) fields.push("geometry_quality", "quad", "smart_low_poly", "generate_parts", "compress");
  if (model === "P2-20260801") fields.push("quad");
  if (model === H35_MODEL) fields.push("upscale");
  for (const key of ["geometry_quality", "smart_low_poly", "generate_parts", "compress", "quad", "upscale"]) {
    if (present(source[key]) && !fields.includes(key)) throw new Error(key + " is not supported on " + model);
  }
  rejectUnknown(source, fields);

  const body = { type: type, model: model };
  if (type === "text_to_model") {
    body.prompt = text(source.prompt, "prompt", MAX_PROMPT_LENGTH);
    if (present(source.negative_prompt)) body.negative_prompt = text(source.negative_prompt, "negative_prompt", MAX_NEGATIVE_PROMPT_LENGTH);
  } else if (type === "image_to_model") {
    if (!present(source.input)) throw new Error("input is required");
    body.input = imageURL(source.input, "input");
  } else {
    if (!present(source.inputs)) throw new Error("inputs is required");
    body.inputs = viewImages(source.inputs, "inputs");
  }
  for (const key of ["model_seed", "image_seed", "texture_seed"]) {
    const seed = optionalInteger(source[key], key, 0, null);
    if (seed !== undefined) body[key] = seed;
  }
  for (const key of ["delight", "auto_size", "export_uv", "enable_image_autofix", "quad", "smart_low_poly", "generate_parts", "upscale"]) {
    const flag = optionalBoolean(source[key], key);
    if (flag !== undefined) body[key] = flag;
  }
  // H3.5 has no quad or smart low-poly output and no price for them;
  // a false value asks for nothing and is not sent.
  if (model === H35_MODEL) {
    for (const key of ["quad", "smart_low_poly"]) {
      if (body[key]) throw new Error(key + " is not available on " + H35_MODEL + " (H3.5)");
      delete body[key];
    }
  }
  const texture = optionalBoolean(source.texture, "texture");
  const pbr = optionalBoolean(source.pbr, "pbr");
  if (body.generate_parts && (texture !== false || pbr !== false)) throw new Error("generate_parts requires texture false and pbr false");
  if (body.generate_parts && (body.quad || body.smart_low_poly)) throw new Error("generate_parts cannot be combined with quad or smart_low_poly");
  body.texture = texture === undefined ? true : texture;
  body.pbr = pbr === undefined ? true : pbr;
  if (present(source.texture_version)) body.texture_version = enumValue(source.texture_version, "texture_version", TEXTURE_VERSIONS);
  if (present(source.texture_quality)) body.texture_quality = enumValue(source.texture_quality, "texture_quality", TEXTURE_QUALITIES);
  checkTextureQuality(body.texture_version, body.texture_quality);
  // fast runs on texture v3.5, which Tripo also uses when texture_version is
  // omitted or v3.0 on v3 and newer geometry.
  if (body.texture_quality === "fast" && (body.texture_version === RETIRED_V25 || (!body.texture_version && model === RETIRED_V25)))
    throw new Error("texture_quality fast requires texture_version " + DEFAULT_TEXTURE_VERSION);
  if (present(source.geometry_quality)) {
    if (model === "v2.5-20250123") throw new Error("geometry_quality requires a v3 model");
    body.geometry_quality = enumValue(source.geometry_quality, "geometry_quality", ["standard", "detailed"]);
  }
  if (model === "v2.5-20250123") {
    for (const key of ["quad", "smart_low_poly", "generate_parts", "compress", "auto_size"]) {
      if (present(body[key]) || present(source[key])) throw new Error(key + " requires a v3 model");
    }
  }
  if (present(source.compress)) body.compress = enumValue(source.compress, "compress", ["geometry"]);
  if (present(source.texture_alignment)) body.texture_alignment = enumValue(source.texture_alignment, "texture_alignment", ["original_image", "geometry"]);
  if (present(source.orientation)) body.orientation = enumValue(source.orientation, "orientation", ["default", "align_image"]);
  if (present(source.export_orientation)) body.export_orientation = enumValue(source.export_orientation, "export_orientation", ORIENTATIONS);
  if (present(source.face_limit)) body.face_limit = source.face_limit;
  checkFaceLimit(body, model);
  return body;
}

function checkTextureQuality(version, quality) {
  if (version === S_TEXTURE_VERSION && quality && quality !== "standard")
    throw new Error(S_TEXTURE_VERSION + " requires texture_quality standard");
}

function textureGuide(value) {
  const prompt = plainObject(value);
  if (!prompt) throw new Error("texture_prompt must be an object");
  rejectUnknown(prompt, ["text", "image", "images", "style_image"]);
  const modes = ["text", "image", "images"].filter(function (key) {
    return present(prompt[key]);
  });
  if (modes.length !== 1) throw new Error("texture_prompt takes exactly one of text, image or images");
  if (present(prompt.style_image) && modes[0] !== "text") throw new Error("texture_prompt.style_image is only valid with text");
  const out = {};
  if (modes[0] === "text") out.text = text(prompt.text, "texture_prompt.text", MAX_TEXTURE_PROMPT_LENGTH);
  if (modes[0] === "image") out.image = { url: imageURL(prompt.image, "texture_prompt.image") };
  if (modes[0] === "images") out.images = viewImages(prompt.images, "texture_prompt.images");
  if (present(prompt.style_image)) out.style_image = { url: imageURL(prompt.style_image, "texture_prompt.style_image") };
  return out;
}

function partNames(value) {
  if (!Array.isArray(value) || !value.length) throw new Error("part_names must be a non-empty array of strings");
  return value.map(function (name, index) {
    return text(name, "part_names[" + index + "]", 256);
  });
}

function setInput(body, source, allowURL) {
  const ref = modelInput(source.input, "input", allowURL);
  body.input = ref.input;
  return ref;
}

// Processing operations. Tripo's own version field, model, is kept as
// version so it never collides with the gateway model.
function operationRequest(source, type) {
  const body = { type: type };
  if (type === "image_to_splat") {
    rejectUnknown(source, ["model", "input", "model_seed"]);
    if (!present(source.input)) throw new Error("input is required");
    body.input = imageURL(source.input, "input");
    const seed = optionalInteger(source.model_seed, "model_seed", 0, null);
    if (seed !== undefined) body.model_seed = seed;
    return body;
  }
  if (type === "texture_model") {
    rejectUnknown(source, ["model", "input", "texture_prompt", "pbr", "texture_seed", "texture_alignment", "texture_quality", "part_names", "compress", "bake", "delight"]);
    setInput(body, source, true);
    body.version = present(source.model) ? enumValue(source.model, "model", TEXTURE_VERSIONS) : DEFAULT_TEXTURE_VERSION;
    // Explicit v3.5 enables de-lighting. Preserve the omitted-model default.
    if (!present(source.model) && !present(source.delight)) body.delight = false;
    body.texture_quality = present(source.texture_quality) ? enumValue(source.texture_quality, "texture_quality", TEXTURE_QUALITIES) : "standard";
    checkTextureQuality(body.version, body.texture_quality);
    if (body.texture_quality === "fast" && body.version === RETIRED_V25) throw new Error("texture_quality fast requires model " + DEFAULT_TEXTURE_VERSION);
    if (present(source.texture_prompt)) body.texture_prompt = textureGuide(source.texture_prompt);
    for (const key of ["pbr", "bake", "delight"]) {
      const flag = optionalBoolean(source[key], key);
      if (flag !== undefined) body[key] = flag;
    }
    const seed = optionalInteger(source.texture_seed, "texture_seed", 0, null);
    if (seed !== undefined) body.texture_seed = seed;
    if (present(source.texture_alignment)) body.texture_alignment = enumValue(source.texture_alignment, "texture_alignment", ["original_image", "geometry"]);
    if (present(source.part_names)) body.part_names = partNames(source.part_names);
    if (present(source.compress)) body.compress = enumValue(source.compress, "compress", ["geometry"]);
    return body;
  }
  if (type === "convert_model") {
    rejectUnknown(source, ["model", "input", "format", "quad", "force_symmetry", "face_limit", "flatten_bottom", "flatten_bottom_threshold", "texture_size", "texture_format", "bake", "pack_uv", "export_vertex_colors", "pivot_to_center_bottom", "scale_factor", "scale_mode", "scale_value", "with_animation", "animate_in_place", "part_names", "export_orientation", "fbx_preset", "texture_packaging"]);
    if (present(source.model)) throw new Error("model is not supported on format conversion");
    setInput(body, source, true);
    if (!present(source.format)) throw new Error("format is required");
    body.format = enumValue(source.format, "format", CONVERT_FORMATS);
    for (const key of ["quad", "force_symmetry", "flatten_bottom", "bake", "pack_uv", "export_vertex_colors", "pivot_to_center_bottom", "with_animation", "animate_in_place"]) {
      const flag = optionalBoolean(source[key], key);
      if (flag !== undefined) body[key] = flag;
    }
    if (body.force_symmetry && !body.quad) throw new Error("force_symmetry requires quad true");
    if (body.export_vertex_colors && body.format !== "OBJ" && body.format !== "GLTF") throw new Error("export_vertex_colors is only valid for OBJ and GLTF");
    const faces = optionalInteger(source.face_limit, "face_limit", 1, null);
    if (faces !== undefined) body.face_limit = faces;
    const size = optionalInteger(source.texture_size, "texture_size", 1, null);
    if (size !== undefined) body.texture_size = size;
    const threshold = optionalNumber(source.flatten_bottom_threshold, "flatten_bottom_threshold", 0);
    if (threshold !== undefined) body.flatten_bottom_threshold = threshold;
    const scale = optionalNumber(source.scale_factor, "scale_factor", 0);
    if (scale !== undefined) {
      if (scale === 0) throw new Error("scale_factor must be greater than 0");
      body.scale_factor = scale;
    }
    if (present(source.texture_format)) body.texture_format = enumValue(source.texture_format, "texture_format", TEXTURE_FORMATS);
    if (present(source.export_orientation)) body.export_orientation = enumValue(source.export_orientation, "export_orientation", ORIENTATIONS);
    if (present(source.fbx_preset)) body.fbx_preset = enumValue(source.fbx_preset, "fbx_preset", FBX_PRESETS);
    if (present(source.scale_mode) || present(source.scale_value)) convertScale(body, source);
    if (present(source.texture_packaging)) {
      body.texture_packaging = enumValue(source.texture_packaging, "texture_packaging", ["embedded", "zip"]);
      if (body.format !== "FBX") throw new Error("texture_packaging is only valid for FBX");
    }
    if (present(source.part_names)) body.part_names = partNames(source.part_names);
    return body;
  }
  if (type === "animate_rig") {
    rejectUnknown(source, ["model", "input", "rig_type", "spec", "out_format"]);
    setInput(body, source, true);
    // Tripo's default rig model is v1.0; sending it keeps the request explicit.
    body.version = present(source.model) ? enumValue(source.model, "model", RIG_MODELS) : "v1.0-20240301";
    if (present(source.rig_type)) body.rig_type = enumValue(source.rig_type, "rig_type", RIG_TYPES);
    if (present(source.spec)) body.spec = enumValue(source.spec, "spec", RIG_SPECS);
    if (body.version === "v1.0-20240301" && body.rig_type && body.rig_type !== "biped") throw new Error("rig model v1.0-20240301 rigs biped models only");
    if (body.rig_type === "others" && body.version !== "v3.0-20260909") throw new Error("rig_type others requires model v3.0-20260909");
    if (body.spec && ["unity", "unreal", "vrm", "actorcore"].includes(body.spec) && body.version === "v1.0-20240301")
      throw new Error("spec " + body.spec + " requires model v2.5-20260210 or v3.0-20260909");
    if (present(source.out_format)) body.out_format = enumValue(source.out_format, "out_format", ["glb", "fbx"]);
    return body;
  }
  if (type === "animate_retarget") {
    rejectUnknown(source, ["model", "input", "animation", "animations", "out_format", "bake_animation", "export_with_geometry", "animate_in_place"]);
    if (present(source.model)) throw new Error("model is not supported on retargeting");
    setInput(body, source, false);
    if (present(source.animation) === present(source.animations)) throw new Error("retargeting takes exactly one of animation or animations");
    if (present(source.animation)) body.animation = text(source.animation, "animation", 128);
    else {
      if (!Array.isArray(source.animations) || !source.animations.length || source.animations.length > MAX_ANIMATIONS)
        throw new Error("animations must hold 1 to " + MAX_ANIMATIONS + " preset ids");
      body.animations = source.animations.map(function (name, index) {
        return text(name, "animations[" + index + "]", 128);
      });
      if (new Set(body.animations).size !== body.animations.length) throw new Error("animations must be unique");
    }
    for (const key of ["export_with_geometry", "animate_in_place"]) {
      const flag = optionalBoolean(source[key], key);
      if (flag !== undefined) body[key] = flag;
    }
    // bake_animation is deprecated and ignored by Tripo; it is accepted and dropped.
    optionalBoolean(source.bake_animation, "bake_animation");
    if (present(source.out_format)) body.out_format = enumValue(source.out_format, "out_format", ["glb", "fbx"]);
    return body;
  }
  // highpoly_to_lowpoly
  rejectUnknown(source, ["model", "input", "face_limit", "quad", "smart_uv", "bake", "part_names"]);
  setInput(body, source, true);
  body.version = present(source.model) ? enumValue(source.model, "model", RETOPOLOGY_MODELS) : DEFAULT_RETOPOLOGY_MODEL;
  const quad = optionalBoolean(source.quad, "quad");
  const smartUV = optionalBoolean(source.smart_uv, "smart_uv");
  const bake = optionalBoolean(source.bake, "bake");
  body.quad = quad === undefined ? false : quad;
  if (smartUV !== undefined) {
    if (body.version !== "v3.0" && body.version !== "v4.0") throw new Error("smart_uv requires model v3.0 or v4.0");
    body.smart_uv = smartUV;
  }
  if (body.version === "v1.0" && (bake !== undefined || present(source.part_names))) throw new Error("model v1.0 takes no bake or part_names");
  if (bake !== undefined) body.bake = bake;
  if (present(source.part_names)) body.part_names = partNames(source.part_names);
  if (present(source.face_limit)) {
    if (body.version === "v4.0") optionalInteger(source.face_limit, "face_limit", 500, body.quad ? 25000 : 20000);
    else if (body.version === "v3.0") optionalInteger(source.face_limit, "face_limit", 500, body.quad ? 10000 : 20000);
    else optionalInteger(source.face_limit, "face_limit", 1, null);
    body.face_limit = source.face_limit;
  }
  return body;
}

// scale_mode + scale_value on format conversion: sent together, never with
// the legacy scale_factor; target sizes are meters within Tripo's per-format
// range.
function convertScale(body, source) {
  if (!present(source.scale_mode) || !present(source.scale_value)) throw new Error("scale_mode and scale_value must be sent together");
  if (present(source.scale_factor)) throw new Error("scale_factor cannot be combined with scale_mode or scale_value");
  const mode = enumValue(source.scale_mode, "scale_mode", SCALE_MODES);
  const value = optionalNumber(source.scale_value, "scale_value", 0);
  if (value === 0) throw new Error("scale_value must be greater than 0");
  if (mode !== "factor") {
    if (body.format === "OBJ") throw new Error("OBJ takes scale_mode factor only");
    const max = body.format === "STL" || body.format === "3MF" ? 10 : 1000;
    if (value < 0.001 || value > max) throw new Error("scale_value for " + mode + " on " + body.format + " must be from 0.001 to " + max + " meters");
    if (body.format === "FBX" && body.fbx_preset && body.fbx_preset !== "blender" && body.fbx_preset !== "bake_scale")
      throw new Error("scale_mode " + mode + " on FBX requires fbx_preset blender or bake_scale");
  }
  body.scale_mode = mode;
  body.scale_value = value;
}

// Validates a request and keeps only Tripo's documented fields, so an
// unlisted field cannot change what the reserved charge covers. The result
// carries the operation as type, as Tripo's task results name it.
function tripoRequest(source, type, model) {
  if (!plainObject(source)) throw new Error("request body must be an object");
  if (!Object.prototype.hasOwnProperty.call(PATHS, type)) throw new Error("unsupported operation: " + type);
  if (isGenerationType(type)) {
    if (!GENERATION_MODELS.includes(model)) throw new Error((model || "model") + " is not a Tripo 3D generation model; use " + GENERATION_MODELS.join(", "));
    return generationRequest(source, type, model);
  }
  return operationRequest(source, type);
}

// The request's stored form: the normalized body with type, which earlier
// hooks already validated; it is validated again so every hook enforces it.
function storedRequest(ctx) {
  const stored = plainObject(ctx.requestBody);
  if (!stored) throw new Error("request body must be an object");
  const type = trimmed(stored.type);
  if (isGenerationType(type)) {
    const source = Object.assign({}, stored);
    delete source.type;
    return tripoRequest(source, type, generationModel(ctx, stored.model));
  }
  if (!Object.prototype.hasOwnProperty.call(OPERATION_MODELS, type)) throw new Error("unsupported operation: " + (type || "none"));
  const source = Object.assign({}, stored);
  delete source.type;
  if (present(source.version)) source.model = source.version;
  delete source.version;
  return tripoRequest(source, type, "");
}

// The geometry model a generation runs on: the channel's mapped name first,
// then the stored one.
function generationModel(ctx, stored) {
  const names = [ctx.upstreamModel, ctx.model, stored].map(trimmed).filter(Boolean);
  for (const name of names) {
    if (GENERATION_MODELS.includes(name)) return name;
  }
  return names[0] || "";
}

function generationCredits(body) {
  const model = body.model;
  let credits = (BASE_CREDITS[model] || BASE_CREDITS.H)[body.type];
  if (body.texture || body.pbr) credits += TEXTURE_CREDITS;
  credits += TEXTURE_QUALITY_CREDITS[body.texture_quality || "standard"];
  const h35 = model === H35_MODEL;
  if (body.geometry_quality === "detailed") credits += h35 ? H35_GEOMETRY_DETAILED_CREDITS : GEOMETRY_DETAILED_CREDITS;
  if (isHModel(model) && body.quad) credits += QUAD_CREDITS;
  if (body.smart_low_poly) credits += SMART_LOW_POLY_CREDITS;
  if (body.generate_parts) credits += h35 ? H35_GENERATE_PARTS_CREDITS : GENERATE_PARTS_CREDITS;
  return credits;
}

// Any non-default value of these convert options bills the advanced price.
function advancedConvert(body) {
  return (
    body.quad === true ||
    present(body.face_limit) ||
    body.flatten_bottom === true ||
    (present(body.flatten_bottom_threshold) && body.flatten_bottom_threshold !== 0.01) ||
    (present(body.texture_size) && body.texture_size !== 4096) ||
    (present(body.texture_format) && body.texture_format !== "JPEG") ||
    body.pivot_to_center_bottom === true ||
    (present(body.scale_factor) && body.scale_factor !== 1) ||
    (present(body.scale_mode) && !(body.scale_mode === "factor" && body.scale_value === 1))
  );
}

// The list-price credits a validated request reserves.
function estimatedCredits(body) {
  let credits;
  if (isGenerationType(body.type)) credits = generationCredits(body);
  else if (body.type === "image_to_splat") credits = SPLAT_CREDITS;
  else if (body.type === "texture_model") credits = RETEXTURE_CREDITS[body.texture_quality];
  else if (body.type === "convert_model") credits = advancedConvert(body) ? CONVERT_CREDITS.advanced : CONVERT_CREDITS.basic;
  else if (body.type === "animate_rig") credits = RIG_CREDITS;
  else if (body.type === "animate_retarget") credits = RETARGET_CREDITS_PER_ANIMATION * (body.animations ? body.animations.length : 1);
  else credits = RETOPOLOGY_CREDITS[body.version][body.quad ? 1 : 0];
  if (!(credits > 0)) throw new Error("this request has no Tripo price");
  return Math.min(credits, MAX_CREDITS);
}

// USD at Tripo's rate of 1 credit = 0.01 USD, kept to the 0.0001 USD that
// two-decimal credit counts need.
function usdOf(credits) {
  return Math.round(credits * 100) / 10000;
}

// The usage facts of a credit count: credits and the same charge in USD.
function usageOf(credits) {
  return { credits: Math.min(credits, MAX_CREDITS), usd: Math.min(usdOf(credits), MAX_USD) };
}

function gatewayModel(type, model) {
  return isGenerationType(type) ? model : OPERATION_MODELS[type];
}

function submitIntent(type, source) {
  const model = isGenerationType(type) ? trimmed(source.model) : "";
  const body = tripoRequest(source, type, model);
  const intent = { kind: "submit", model: gatewayModel(type, model), action: type, requestBody: body };
  if (body.input && !isURL(body.input) && !isGenerationType(type) && type !== "image_to_splat") intent.originTaskIds = [body.input];
  return intent;
}

// Tripo's request body for a validated request: the type is the endpoint,
// version is Tripo's model field again, and gateway task ids become Tripo
// task ids.
function upstreamBody(body, originTasks) {
  const out = Object.assign({}, body);
  delete out.type;
  if (present(out.version)) {
    out.model = out.version;
    delete out.version;
  }
  if (out.input && !isURL(out.input) && !isGenerationType(body.type) && body.type !== "image_to_splat") {
    let id = "";
    for (const task of originTasks || []) {
      if (task && task.taskId === out.input && trimmed(task.upstreamTaskId)) id = trimmed(task.upstreamTaskId);
    }
    if (!id) throw new Error("task " + out.input + " is not available");
    out.input = id;
  }
  return out;
}

function authHeaders(ctx) {
  return { Accept: "application/json", Authorization: "Bearer " + ctx.apiKey };
}

// On a New API channel the same plugin answers on another gateway, which
// serves Tripo's wire format under /<plugin key> and takes its own token as
// the Bearer key. Its replies carry its own task ids, which this gateway
// stores as the upstream ids.
function viaGateway(ctx) {
  return Boolean(ctx.upstream && ctx.upstream.kind === "new_api");
}

function apiRoot(ctx) {
  return trimmed(ctx.baseUrl).replace(/\/+$/, "") + (viaGateway(ctx) ? "/" + PLUGIN_KEY : "");
}

// The task object of a Tripo reply ({code, data}); a bare task object is
// accepted as well.
function taskObject(body) {
  const object = plainObject(body);
  if (!object) return null;
  const data = plainObject(object.data);
  if (data && (present(data.status) || present(data.task_id))) return data;
  if (present(object.status) && present(object.task_id)) return object;
  return null;
}

function extension(url) {
  const path = trimmed(url).split("?")[0].split("#")[0].toLowerCase();
  const match = /\.([a-z0-9]+)$/.exec(path);
  return match ? match[1] : "";
}

const MODEL_MIME_TYPES = {
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  fbx: "application/octet-stream",
  obj: "model/obj",
  stl: "model/stl",
  "3mf": "model/3mf",
  usdz: "model/vnd.usdz+zip",
  zip: "application/zip",
  splat: "application/octet-stream",
};
const IMAGE_MIME_TYPES = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

// The deliverables of a successful task: the model file and the rendered
// preview image, each with its Tripo URL. Tripo names them model_url and
// rendered_image_url (model and pbr_model on older replies).
function artifactEntries(data) {
  const task = taskObject(data);
  if (!task || task.status !== "success") return [];
  const output = plainObject(task.output) || {};
  const entries = [];
  const modelURL = trimmed(output.model_url) || trimmed(output.pbr_model) || trimmed(output.model);
  if (modelURL) {
    const entry = { key: "model", type: "file", url: modelURL };
    const mimeType = MODEL_MIME_TYPES[extension(modelURL)];
    if (mimeType) entry.mimeType = mimeType;
    entries.push(entry);
  }
  const previewURL = trimmed(output.rendered_image_url) || trimmed(output.rendered_image);
  if (previewURL) {
    const entry = { key: "preview", type: "image", url: previewURL };
    const mimeType = IMAGE_MIME_TYPES[extension(previewURL)];
    if (mimeType) entry.mimeType = mimeType;
    entries.push(entry);
  }
  return entries;
}

function failureReason(task) {
  const object = task || {};
  const message = trimmed(object.error_message || object.error_msg);
  const code = trimmed(object.error_code);
  const status = trimmed(object.status);
  if (message && code) return message + " (" + code + ")";
  return message || (code ? "task failed (" + code + ")" : "task " + (status || "failed"));
}

// The USD cost Tripo reports on a finished task (cost_amount, a decimal
// string such as "0.40", with currency USD), or null.
function costAmount(task) {
  const currency = trimmed(task.currency).toUpperCase();
  if (currency && currency !== "USD") return null;
  const value = trimmed(task.cost_amount);
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

// Tripo's task object with the gateway's download addresses in place of
// Tripo's URLs, which expire after a few minutes. credits_consumed is the
// count this gateway bills, so a gateway in front of it settles the same.
function publicTask(data, taskId, artifacts) {
  const task = taskObject(data) || {};
  const out = { task_id: taskId };
  for (const key of ["type", "status", "progress", "error_code", "error_message", "created_at", "completed_at"]) {
    if (task[key] !== undefined) out[key] = task[key];
  }
  if (task.status === "success" && typeof task.credits_consumed === "number" && Number.isFinite(task.credits_consumed)) out.credits_consumed = task.credits_consumed;
  if (task.status === "success" && costAmount(task) !== null) {
    out.cost_amount = trimmed(task.cost_amount);
    out.currency = "USD";
  }
  if (plainObject(task.output)) {
    const output = {};
    const urls = {};
    for (const key of Object.keys(artifacts || {})) urls[key] = trimmed(artifacts[key].url);
    for (const key of Object.keys(task.output)) {
      const value = task.output[key];
      if (/_url$/.test(key) || key === "model" || key === "pbr_model" || key === "rendered_image") continue;
      output[key] = value;
    }
    if (urls.model) output.model_url = urls.model;
    if (urls.preview) output.rendered_image_url = urls.preview;
    out.output = output;
  }
  return { code: 0, data: out };
}

function nativeDecoder(type) {
  return function (ctx) {
    if (!ctx.body || ctx.body.kind !== "json") throw new Error("JSON body required");
    const body = plainObject(ctx.body.value);
    if (!body) throw new Error("request body must be an object");
    if (isGenerationType(type) && !trimmed(body.model)) throw new Error("model is required");
    return submitIntent(type, body);
  };
}

export const native = {
  textToModel: nativeDecoder("text_to_model"),
  imageToModel: nativeDecoder("image_to_model"),
  multiviewToModel: nativeDecoder("multiview_to_model"),
  imageToSplat: nativeDecoder("image_to_splat"),
  textureModel: nativeDecoder("texture_model"),
  convertModel: nativeDecoder("convert_model"),
  rigModel: nativeDecoder("animate_rig"),
  retargetAnimation: nativeDecoder("animate_retarget"),
  retopologize: nativeDecoder("highpoly_to_lowpoly"),
  taskCreated: function (ctx, task) {
    return { code: 0, data: { task_id: task.task_id } };
  },
  taskStatus: function (ctx, task) {
    const data = taskObject(task.data) || {};
    // The gateway can fail a task Tripo still reports as running, after
    // poll failures or the task timeout.
    if (task.status === "FAILURE" && data.status !== "failed" && data.status !== "cancelled") {
      const out = publicTask(task.data, task.task_id, null);
      out.data.status = "failed";
      out.data.error_message = task.fail_reason || "task failed";
      delete out.data.output;
      return out;
    }
    return publicTask(task.data, task.task_id, ctx.artifacts);
  },
  error: function (ctx, error) {
    return { code: error.code, status: "error", message: error.message };
  },
};

export function buildSubmitRequest(ctx) {
  const body = storedRequest(ctx);
  return {
    url: apiRoot(ctx) + PATHS[body.type],
    method: "POST",
    headers: Object.assign({ "Content-Type": "application/json" }, authHeaders(ctx)),
    body: upstreamBody(body, ctx.originTasks),
    action: body.type,
  };
}

export function parseSubmitResponse(ctx, resp) {
  const body = plainObject(resp.body);
  if (body && present(body.code) && body.code !== 0) throw new Error("Tripo rejected the task: " + trimmed(body.message || body.code));
  const data = body ? plainObject(body.data) : null;
  const id = data ? trimmed(data.task_id) : "";
  if (!id) throw new Error("Tripo did not return a task_id");
  return { taskId: id, taskData: body };
}

export function extractUsage(ctx) {
  // Legacy per-call prices have no ratio to scale.
  if (ctx.usagePurpose === "billing_ratios") return null;
  return usageOf(estimatedCredits(storedRequest(ctx)));
}

export function buildQueryRequest(ctx) {
  return {
    url: apiRoot(ctx) + "/v3/tasks/" + encodeURIComponent(ctx.taskId),
    method: "GET",
    headers: authHeaders(ctx),
  };
}

function progressText(task) {
  const value = Number(task.progress);
  if (!Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(100, Math.round(value))) + "%";
}

export function parseTaskResult(ctx, body) {
  const object = plainObject(body);
  if (object && present(object.code) && object.code !== 0)
    return { status: "UNKNOWN", reason: "Tripo answered code " + object.code + (object.message ? ": " + trimmed(object.message) : "") };
  const task = taskObject(body);
  const status = task ? trimmed(task.status) : "";
  const progress = task ? progressText(task) : undefined;
  if (status === "queued") return { status: "QUEUED", progress: "0%" };
  if (status === "running") return progress ? { status: "IN_PROGRESS", progress: progress } : { status: "IN_PROGRESS" };
  if (status === "success") return artifactEntries(body).length ? { status: "SUCCESS", progress: "100%" } : { status: "FAILURE", reason: "Tripo returned no output" };
  // Tripo releases the frozen credits of failed and cancelled tasks, so the
  // gateway refunds them too. banned and expired come from older replies.
  if (["failed", "cancelled", "banned", "expired"].includes(status)) return { status: "FAILURE", reason: failureReason(task) };
  return { status: "UNKNOWN", reason: "unrecognized status: " + (status || "none") };
}

// Tripo reports what it charged twice: credits_consumed in credits
// (fractional on discounted accounts) and, since 2026-12-01, cost_amount in
// USD. usd settles on cost_amount when present, else on credits x 0.01;
// credits settles on credits_consumed, else on cost_amount x 100. Without
// either, or with zero, the reserved list price stays.
export function extractUsageOnComplete(task, result, body) {
  const data = taskObject(body);
  if (!data || data.status !== "success") return null;
  let credits = Number(data.credits_consumed);
  if (!Number.isFinite(credits) || !(credits > 0)) credits = 0;
  let usd = costAmount(data);
  if (!(usd > 0)) usd = 0;
  if (!credits && !usd) return null;
  if (!credits) credits = Math.round(usd * 10000) / 100;
  if (!usd) usd = usdOf(credits);
  return { credits: Math.min(credits, MAX_CREDITS), usd: Math.min(usd, MAX_USD) };
}

export function listArtifacts(task) {
  if (task.status !== "SUCCESS") return [];
  return artifactEntries(task.data).map(function (entry) {
    const artifact = { key: entry.key, type: entry.type };
    if (entry.mimeType) artifact.mimeType = entry.mimeType;
    return artifact;
  });
}

function artifactURL(data, key) {
  for (const entry of artifactEntries(data)) {
    if (entry.key === key) return entry.url;
  }
  return "";
}

// Tripo's output URLs expire after about five minutes, so a download asks
// Tripo for fresh ones first and falls back to the URL from the last poll.
// Another gateway serves each file as an artifact of its own task.
export function buildContentRequest(ctx) {
  if (viaGateway(ctx)) {
    if (!trimmed(ctx.upstreamTaskId) || !artifactURL(ctx.data, ctx.artifactKey)) throw new Error("artifact_not_found");
    return {
      url: trimmed(ctx.baseUrl).replace(/\/+$/, "") + "/v1/tasks/" + encodeURIComponent(ctx.upstreamTaskId) + "/artifacts/" + encodeURIComponent(ctx.artifactKey) + "/content",
      method: ctx.clientRequest && ctx.clientRequest.method === "HEAD" ? "HEAD" : "GET",
      headers: { Authorization: "Bearer " + ctx.apiKey },
    };
  }
  let url = "";
  if (trimmed(ctx.upstreamTaskId)) {
    try {
      const response = utils.fetch({
        url: ctx.baseUrl + "/v3/tasks/" + encodeURIComponent(ctx.upstreamTaskId),
        headers: authHeaders(ctx),
      });
      if (response.status === 200) url = artifactURL(response.body, ctx.artifactKey);
    } catch (_error) {
      url = "";
    }
  }
  if (!url) url = artifactURL(ctx.data, ctx.artifactKey);
  if (!url) throw new Error("artifact_not_found");
  return { url: url, method: ctx.clientRequest.method, credentialless: true };
}
