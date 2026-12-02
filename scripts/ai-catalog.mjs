import assert from "node:assert/strict";

// AI providers and models are catalog categories, not runtime routes. A listing
// here says a provider or model exists; it says nothing about authorization,
// routing, pricing for billing, or that an inference ran.

const PROVIDER_ALIASES = {
  openai: "openai",
  anthropic: "anthropic",
  google: "google",
  "x-ai": "xai",
  mistralai: "mistral",
  cohere: "cohere",
  deepseek: "deepseek",
  meta: "meta",
  "meta-llama": "meta",
  "z-ai": "z-ai",
};

export const providerShelf = { id: "ai-providers", name: "AI providers", file: "ai-providers", category: "AI providers" };
export const modelShelf = { id: "ai-models", name: "AI models", file: "ai-models", category: "AI models" };

export function buildProviders({ providers, profiles }) {
  assert.equal(providers.version, "spine-marketplace-ai-providers.v1", "Unrecognized AI provider contract");
  assert.equal(profiles.length > 0, true, "AI providers need a consumption profile list");
  const ids = new Set();
  return providers.providers.map((provider) => {
    const id = `ai-provider-${provider.id}`;
    assert(!ids.has(id), `Duplicate AI provider id: ${id}`);
    ids.add(id);
    assert.deepEqual([...provider.deploymentModes].sort(), provider.deploymentModes, `${id} deployment modes must be sorted`);
    return {
      id,
      name: provider.name,
      kind: "provider",
      category: "AI providers",
      source: "provider-catalog",
      providerId: provider.id,
      adapterId: provider.adapterId,
      tier: provider.tier,
      homepage: provider.homepage,
      authMethods: ["api-key"],
      capabilities: [],
      deploymentModes: provider.deploymentModes,
      supportedProfiles: profiles,
      verified: false,
      profiles,
      note: `Candidate ${provider.tier} provider integration. No credential is held, no capability is asserted and no model is routed until its adapter is deployed and a tenant authorization is verified.`,
    };
  });
}

export function buildModels({ models, providers, profiles }) {
  assert.equal(models.version, "spine-marketplace-ai-models.v1", "Unrecognized AI model contract");
  const known = new Map(providers.providers.map((provider) => [provider.id, provider]));
  const ids = new Set();
  return models.models.map((model) => {
    assert(!ids.has(model.id), `Duplicate AI model id: ${model.id}`);
    ids.add(model.id);
    const canonical = PROVIDER_ALIASES[model.vendorId];
    // A vendor without a provider listing stays vendor-only; do not invent one.
    const provider = canonical ? known.get(canonical) : undefined;
    if (provider) assert(provider, `Alias points at a provider that is not listed: ${model.vendorId}`);
    return {
      id: model.id,
      name: model.name,
      kind: "model",
      category: "AI models",
      source: "provider-catalog",
      ...(provider && { providerId: provider.id }),
      vendorId: model.vendorId,
      upstreamModelId: model.upstreamModelId,
      servedBy: model.servedBy,
      contextWindow: model.contextWindow ?? undefined,
      inputModalities: model.inputModalities,
      outputModalities: model.outputModalities,
      supportsReasoning: model.supportsReasoning,
      pricingPerToken: model.pricingPerToken,
      lifecycle: model.lifecycle,
      createdAt: model.createdAt ?? undefined,
      profiles,
      note: provider
        ? `Listed by ${model.servedBy} for provider ${provider.name}. Discovery only: not routed, not authorized and not invoked.`
        : `Listed by ${model.servedBy} under an unlisted vendor (${model.vendorId}). Discovery only: not routed, not authorized and not invoked.`,
    };
  });
}
