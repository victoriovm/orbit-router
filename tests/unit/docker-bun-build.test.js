import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync(new URL("../../Dockerfile", import.meta.url), "utf8");
const dockerignore = readFileSync(new URL("../../.dockerignore", import.meta.url), "utf8");

describe("Docker Bun dependency installation", () => {
  it("installs locked, hoisted dependencies with a persistent Bun cache", () => {
    expect(dockerfile).toContain("COPY package.json bun.lock* ./");
    expect(dockerfile).toContain("--mount=type=cache,target=/root/.bun/install/cache");
    expect(dockerfile).toContain("bun install --frozen-lockfile --linker=hoisted");
    expect(dockerfile).toContain('--registry="${NPM_REGISTRY}"');
  });

  it("allows the publishing workflow to build releases without a Bun lockfile", () => {
    expect(dockerfile).toContain("if [ -f bun.lock ]; then");
    expect(dockerfile).toContain('bun install --linker=hoisted --registry="${NPM_REGISTRY}";');
  });

  it("keeps the build, lifecycle hooks and runtime on Node", () => {
    expect(dockerfile).toContain("target=/app/.next/cache npm run build");
    expect(dockerfile).toContain('require("better-sqlite3")');
    expect(dockerfile).toContain('CMD ["node", "custom-server.js"]');
    const runner = dockerfile.split("AS runner")[1];
    expect(runner).not.toMatch(/COPY --from=bun|bun install/);
  });

  it("installs lazy runtime dependencies independently of application source", () => {
    expect(dockerfile).toContain("FROM deps AS lazy-runtime");
    expect(dockerfile).toContain('require(`/app/node_modules/${name}/package.json`).version');
    expect(dockerfile).toContain("COPY --from=lazy-runtime /opt/lazy-runtime/node_modules/. ./node_modules/");
    expect(dockerfile.indexOf("FROM deps AS lazy-runtime")).toBeLessThan(dockerfile.indexOf("COPY . ./"));
  });

  it("excludes local Next build output from the Docker context", () => {
    expect(dockerignore.split(/\r?\n/)).toEqual(expect.arrayContaining(["node_modules", ".next", ".next-cli-build"]));
  });
});
