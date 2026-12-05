import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PROVIDERS, PROVIDER_MODELS } from "../../open-sse/providers/index.js";
import REGISTRY from "../../open-sse/providers/registry/index.js";
import { parseModel, resolveProviderAlias } from "../../open-sse/services/model.js";
import { AI_PROVIDERS, APIKEY_PROVIDERS, FREE_TIER_PROVIDERS } from "../../src/shared/constants/providers.js";

const EXPECTED_PROVIDERS = [
  {
    id: "phoenix-grove",
    alias: "pgs",
    name: "Phoenix Grove",
    baseUrl: "https://api.pgsgrove.com/v1/chat/completions",
    validateUrl: "https://api.pgsgrove.com/v1/models",
  },
  {
    id: "vultr",
    alias: "vultr",
    name: "Vultr",
    baseUrl: "https://api.vultrinference.com/v1/chat/completions",
    validateUrl: "https://api.vultrinference.com/v1/models",
  },
  {
    id: "novita",
    alias: "nov",
    name: "Novita",
    baseUrl: "https://api.novita.ai/openai/chat/completions",
    validateUrl: "https://api.novita.ai/openai/models",
  },
];

describe("Vultr Free provider", () => {
  const paid = REGISTRY.find((provider) => provider.id === "vultr");
  const free = REGISTRY.find((provider) => provider.id === "vultr-free");

  it("inherits Vultr configuration with a distinct free-tier identity", () => {
    expect(free).toEqual({
      ...paid,
      id: "vultr-free",
      alias: "vultr-free",
      uiAlias: "vultr-free",
      category: "freeTier",
      display: { ...paid.display, name: "Vultr Free" },
    });
    expect(REGISTRY.filter((provider) => provider.id === "vultr-free")).toHaveLength(1);
    expect(free.transport).toBe(paid.transport);
    expect(free.authModes).toBe(paid.authModes);
    expect(PROVIDERS["vultr-free"]).toEqual(PROVIDERS.vultr);
  });

  it("appears in freeTier rather than the paid API-key category", () => {
    expect(FREE_TIER_PROVIDERS["vultr-free"]).toMatchObject({
      id: "vultr-free", alias: "vultr-free", name: "Vultr Free",
      authType: "apikey", authModes: ["apikey"], passthroughModels: true,
    });
    expect(AI_PROVIDERS["vultr-free"]).toEqual(FREE_TIER_PROVIDERS["vultr-free"]);
    expect(APIKEY_PROVIDERS["vultr-free"]).toBeUndefined();
    expect(APIKEY_PROVIDERS.vultr).toBeDefined();
  });

  it("routes its prefix independently and preserves the free model suffix", () => {
    expect(resolveProviderAlias("vultr-free")).toBe("vultr-free");
    expect(parseModel("vultr-free/glm-5.3:free")).toEqual({
      provider: "vultr-free", model: "glm-5.3:free", isAlias: false, providerAlias: "vultr-free",
    });
    expect(PROVIDER_MODELS["vultr-free"]).toEqual([]);
  });
});

describe.each(EXPECTED_PROVIDERS)("$name provider", (expected) => {
  const entry = REGISTRY.find((provider) => provider.id === expected.id);

  it("is registered as an API-key provider", () => {
    expect(entry).toMatchObject({
      id: expected.id,
      alias: expected.alias,
      category: "apikey",
      authType: "apikey",
      authModes: ["apikey"],
      passthroughModels: true,
    });
    expect(APIKEY_PROVIDERS[expected.id]).toBeDefined();
    expect(AI_PROVIDERS[expected.id]).toMatchObject({
      name: expected.name,
      alias: expected.alias,
      passthroughModels: true,
    });
  });

  it("uses the requested prefix and OpenAI-compatible endpoints", () => {
    expect(resolveProviderAlias(expected.alias)).toBe(expected.id);
    expect(parseModel(`${expected.alias}/example-model`)).toEqual({
      provider: expected.id,
      model: "example-model",
      isAlias: false,
      providerAlias: expected.alias,
    });
    expect(PROVIDERS[expected.id]).toMatchObject({
      baseUrl: expected.baseUrl,
      validateUrl: expected.validateUrl,
      format: "openai",
    });
    expect(PROVIDER_MODELS[expected.alias]).toEqual([]);
  });

  it("has a local provider logo", async () => {
    const logoPath = fileURLToPath(new URL(`../../public/providers/${expected.id}.png`, import.meta.url));
    expect(existsSync(logoPath)).toBe(true);
  });
});
