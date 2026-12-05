/**
 * End-to-end check for the Vultr discovery route: GET /api/providers/[id]/models
 * must return only text-in/text-out models from the shared Vultr catalogue.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getProviderConnectionById: vi.fn(),
}));

vi.mock("next/server", () => ({
  NextResponse: {
    json(body, init = {}) {
      return new Response(JSON.stringify(body), {
        status: init.status || 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  },
}));

vi.mock("@/models", () => ({
  getProviderConnectionById: mocks.getProviderConnectionById,
  updateProviderConnection: vi.fn(),
}));

vi.mock("@/lib/localDb", () => ({
  getProviderConnectionById: mocks.getProviderConnectionById,
  updateProviderConnection: vi.fn(),
}));

const { GET: listProviderModels } = await import("../../src/app/api/providers/[id]/models/route.js");

const modality = (type) => ({ type, supported_inputs: {} });
const model = (id, input, output) => ({
  id,
  name: id,
  input_modalities: input.map(modality),
  output_modalities: output.map(modality),
});

const CATALOGUE = {
  data: [
    model("glm-5.3-flash", ["text", "image", "file", "video"], ["text"]),
    model("deepseek-v4.1-flash-1017", ["text"], ["text"]),
    model("glm-5.3-flash:free", ["text", "image"], ["text"]),
    model("deepseek-v4.1-flash-1017:free", ["text"], ["text"]),
    model("chatterbox:free", ["text"], ["speech"]),
    model("whisper:free", ["audio"], ["transcription"]),
    model("image:free", ["text"], ["image"]),
    model("video:free", ["text"], ["video"]),
    model("embedding:free", ["text"], ["embeddings"]),
    model("reranker:free", ["text"], ["rerank"]),
    { id: "missing-modalities:free" },
    model("chatterbox", ["text"], ["speech"]),
    model("whisper-large-v3-turbo", ["audio"], ["transcription"]),
    model("z-image-turbo", ["text"], ["image"]),
    model("qwen3-embedding-4b", ["text"], ["embeddings"]),
    model("bge-reranker-v2-m3", ["text"], ["rerank"]),
  ],
};

const request = () => new Request("http://localhost/api/providers/conn-vultr/models");

describe.each([
  { provider: "vultr", ids: ["glm-5.3-flash", "deepseek-v4.1-flash-1017"] },
  { provider: "vultr-free", ids: ["glm-5.3-flash:free", "deepseek-v4.1-flash-1017:free"] },
])("GET /api/providers/[id]/models — $provider", ({ provider, ids }) => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.getProviderConnectionById.mockResolvedValue({
      id: "conn-vultr",
      provider,
      apiKey: "sk-test",
      isActive: true,
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it("drops non-chat entries and keeps text-in/text-out models", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(CATALOGUE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const response = await listProviderModels(request(), { params: Promise.resolve({ id: "conn-vultr" }) });
    const body = await response.json();

    expect(String(fetchSpy.mock.calls[0][0])).toBe("https://api.vultrinference.com/v1/models");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(new Headers(fetchSpy.mock.calls[0][1].headers).get("Authorization")).toBe("Bearer sk-test");
    expect(response.status).toBe(200);
    expect(body.models.map((m) => m.id)).toEqual(ids);
    // Full upstream entry survives the filter, including the :free suffix.
    expect(body.models).toMatchObject(CATALOGUE.data.filter((entry) => ids.includes(entry.id)));
  });
});
