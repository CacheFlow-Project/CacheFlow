// Teste unitare pentru ecranele care se deschid fără cont (#53). Rulare: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPublicRoute } from "./public-routes.ts";

test("start, login și înregistrare se deschid fără cont", () => {
  for (const path of ["/start", "/login", "/inregistrare"]) {
    assert.equal(isPublicRoute(path), true, path);
  }
});

test("subrutele ecranelor publice sunt tot publice", () => {
  assert.equal(isPublicRoute("/login/ceva"), true);
});

test("ecranele cu progres cer cont", () => {
  for (const path of ["/", "/nivel", "/nivel/1", "/nivel/1/exersare", "/examen"]) {
    assert.equal(isPublicRoute(path), false, path);
  }
});

test("o rută care doar începe cu același text nu e publică", () => {
  assert.equal(isPublicRoute("/startx"), false);
  assert.equal(isPublicRoute("/login-admin"), false);
});
