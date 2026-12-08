import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getProviderConnections, getCombos, getDisabledModels } = vi.hoisted(() => ({
  getProviderConnections: vi.fn(),
  getCombos: vi.fn(),
  getDisabledModels: vi.fn(),
}));

vi.mock("@/lib/localDb", () => ({
  getProviderConnections,
  getCombos,
  getCustomModels: vi.fn(async () => []),
  getModelAliases: vi.fn(async () => ({})),
}));
vi.mock("@/lib/disabledModelsDb", () => ({
  getDisabledModels,
}));
vi.mock("@/sse/services/tokenRefresh", () => ({
  updateProviderCredentials: vi.fn(),
}));
vi.mock("@/lib/network/connectionProxy", () => ({
  resolveConnectionProxyConfig: vi.fn(() => null),
}));

import { buildModelsList } from "../../src/app/api/v1/models/route.js";

describe("/v1/models disabled models", () => {
  beforeEach(() => {
    getCombos.mockResolvedValue([]);
    getDisabledModels.mockResolvedValue({});
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({}) })));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("keeps disabled models out of the public list but includes them for dashboard management", async () => {
    getProviderConnections.mockResolvedValue([]);
    getCombos.mockResolvedValue([{ name: "fallback-combo", kind: "llm", models: [] }]);
    getDisabledModels.mockResolvedValue({ combo: ["fallback-combo"] });

    const publicModels = await buildModelsList(["llm"], { skipDynamicFetch: true });
    const dashboardModels = await buildModelsList(["llm"], {
      includeDisabled: true,
      skipDynamicFetch: true,
    });

    expect(publicModels.some((model) => model.id === "fallback-combo")).toBe(false);
    expect(dashboardModels).toContainEqual(expect.objectContaining({
      id: "fallback-combo",
      owned_by: "combo",
      disabled: true,
    }));
  });
});
