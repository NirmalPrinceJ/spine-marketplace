// Syncs a real model inventory from the public OpenRouter catalog.
//
//   npm run sync:models          refresh marketplace/sources/ai-models.json
//   npm run sync:models -- --check   report drift without rewriting
//
// This records what a public catalog says exists. It is discovery only: no
// model has been invoked, and a listed model is not an entitlement or a route.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { json, root } from "./sources.mjs";

const SOURCE = "https://openrouter.ai/api/v1/models";
const TARGET = join(root, "marketplace/sources/ai-models.json");
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const idSafe = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/gu, "-").replace(/^-|-$/gu, "");
const price = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const response = await fetch(SOURCE, { headers: { Accept: "application/json", "User-Agent": UA } });
if (!response.ok) {
  console.error(`Model catalog fetch failed: ${response.status}`);
  process.exit(1);
}
const payload = await response.json();
const raw = Array.isArray(payload.data) ? payload.data : [];
if (raw.length === 0) {
  console.error("Model catalog returned no models.");
  process.exit(1);
}

const models = raw
  .filter((model) => model?.id && model?.name)
  .map((model) => {
    const [vendorSlug] = String(model.id).split("/");
    const inputModalities = model.architecture?.input_modalities ?? [];
    const outputModalities = model.architecture?.output_modalities ?? [];
    return {
      id: idSafe(model.id),
      name: model.name,
      upstreamModelId: model.id,
      vendorId: idSafe(vendorSlug ?? "unknown"),
      servedBy: "openrouter",
      contextWindow: Number.isFinite(model.context_length) ? model.context_length : null,
      inputModalities,
      outputModalities,
      supportsReasoning: Boolean(model.reasoning ?? model.supported_parameters?.includes("reasoning")),
      pricingPerToken: {
        prompt: price(model.pricing?.prompt),
        completion: price(model.pricing?.completion),
      },
      lifecycle: model.expiration_date ? "deprecated" : "stable",
      createdAt: model.created ? new Date(model.created * 1000).toISOString() : null,
    };
  })
  .sort((a, b) => a.id.localeCompare(b.id));

const unique = new Map();
for (const model of models) {
  if (unique.has(model.id)) continue;
  unique.set(model.id, model);
}
const entries = [...unique.values()];
const digest = `sha256:${createHash("sha256").update(JSON.stringify(entries)).digest("hex")}`;

const document = {
  version: "spine-marketplace-ai-models.v1",
  source: { url: SOURCE, catalog: "openrouter", fetchedAt: new Date().toISOString(), reportedCount: raw.length },
  note: "Model inventory observed from a public catalog. Discovery only: nothing here is authorized, routed, priced for billing or proven to run. A model becomes available in Spine only after a provider integration and tenant authorization are verified.",
  count: entries.length,
  digest,
  models: entries,
};

if (process.argv.includes("--check")) {
  const committed = JSON.parse(readFileSync(TARGET, "utf8"));
  const added = entries.filter((model) => !committed.models.some((known) => known.id === model.id));
  const removed = committed.models.filter((model) => !entries.some((known) => known.id === model.id));
  if (added.length === 0 && removed.length === 0) {
    console.log(`Model inventory unchanged: ${entries.length} models.`);
  } else {
    console.log(`Model inventory drifted: +${added.length} added, -${removed.length} removed.`);
    for (const model of added.slice(0, 10)) console.log(`  + ${model.id}`);
    for (const model of removed.slice(0, 10)) console.log(`  - ${model.id}`);
    process.exitCode = 1;
  }
} else {
  writeFileSync(TARGET, json(document));
  console.log(`Synced ${entries.length} models from ${SOURCE} -> marketplace/sources/ai-models.json`);
}
