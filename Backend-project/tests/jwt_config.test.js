import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
test("production startup rejects absent and predictable JWT signing secrets", () => {
  for (const secret of ["", "short", "default_jwt_secret_change_in_production"]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", "await import('./src/config/env.js')"], {
      cwd: new URL("..", import.meta.url), env: { ...process.env, NODE_ENV: "production", JWT_SECRET: secret }, encoding: "utf8"
    });
    assert.notEqual(result.status, 0); assert.match(result.stderr, /strong JWT_SECRET/);
  }
});
