import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../src/app/(dashboard)/dashboard/endpoint/EndpointPageClient.js", import.meta.url), "utf-8");
const route = readFileSync(new URL("../../src/app/(dashboard)/dashboard/endpoint/page.js", import.meta.url), "utf-8");

describe("Endpoint & Key redesign source contracts", () => {
  it("does not load or manage remote-access services from this page", () => {
    expect(source).not.toMatch(/tailscale|tunnel|endpointPing|endpointConstants/i);
    expect(route).not.toContain("getMachineId");
  });

  it("keeps the copyable endpoint without the first-request examples", () => {
    expect(source).toContain('copy(baseUrl, "endpoint")');
    expect(source).not.toContain("Make your first request");
    expect(source).not.toContain("exampleType");
    expect(source).not.toContain("YOUR_API_KEY");
  });

  it("loads authentication independently and cancels obsolete first-run provisioning", () => {
    expect(source).toContain("Promise.allSettled");
    expect(source).toContain('if (keysResult.status === "rejected") throw keysResult.reason');
    expect(source.indexOf("if (cancelled) return")).toBeLessThan(source.indexOf('name: "Default Key"'));
    expect(source).toContain("cancelled = true");
  });

  it("removes access controls and communicates key status through the icon", () => {
    expect(source).not.toContain("KeyAccessControls");
    expect(source).not.toContain("Manage access for");
    expect(source).not.toContain("<span>Status</span>");
    expect(source).not.toContain("<span>Access</span>");
    expect(source).toContain('aria-label={active ? "Active key" : "Paused key"}');
    expect(source).toContain("bg-success/10 text-success");
    expect(source).toContain("bg-danger/10 text-danger");
  });

  it("provides a pressed state for visibility and explicit copy feedback", () => {
    expect(source).toContain("aria-pressed={visibleKeys.has(key.id)}");
    expect(source).toContain('{copied === key.id ? "Copied" : "Copy"}');
  });

  it("lists all keys without search or status filters and keeps management controls", () => {
    for (const contract of ["Pause API Key", "Delete API Key", "handleRequireApiKey", "keys.map((key)"]) {
      expect(source).toContain(contract);
    }
    expect(source).not.toContain("Search API keys");
    expect(source).not.toContain("Filter keys by status");
    expect(source).not.toContain("filteredKeys");
    expect(source).not.toContain("<fieldset");
  });
});
