import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "vite";

test("only an explicit production homepage test loads the RUM SDK", async () => {
  const bundle = await build({
    configFile: false,
    logLevel: "silent",
    define: {
      "import.meta.env.VITE_DD_APPLICATION_ID": JSON.stringify("test-app"),
      "import.meta.env.VITE_DD_CLIENT_TOKEN": JSON.stringify("test-client"),
    },
    build: {
      write: false,
      lib: { entry: "src/rum.ts", formats: ["es"], fileName: "rum" },
      rollupOptions: { external: ["@datadog/browser-rum"] },
    },
  });
  const code = bundle[0].output[0].code.replace(/import\(["']@datadog\/browser-rum["']\)/u, "loadRum()");
  const calls = [];
  const loadRum = async () => ({ datadogRum: { init: (options) => calls.push(options) } });
  for (const href of ["https://hemu.krd/", "https://hemu.krd/auth/callback#rum-test",
    "https://hemu.krd/?x=1#rum-test", "https://preview.web.app/#rum-test", "https://hemu.krd/en/home#rum-test",
    "https://hemu.krd/#rum-test"]) {
    runInNewContext(code, { location: new URL(href), loadRum });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, href === "https://hemu.krd/#rum-test" ? 1 : 0, href);
  }
  assert.equal(calls[0].env, "prod");
  assert.equal(calls[0].sessionReplaySampleRate, 0);
  assert.equal(calls[0].sessionPersistence, "memory");
  // Datadog keeps the original value of a deleted field, so the referrer must be an empty string.
  for (const url of ["https://hemu.krd/", "https://hemu.krd/en/home"]) {
    const event = { view: { url: `${url}#rum-test`, referrer: "private" } };
    assert.equal(calls[0].beforeSend(event), true);
    assert.deepEqual(event.view, { url, referrer: "" });
  }
});

test("only the homepage CSP adds Datadog EU intake", async () => {
  const { hosting } = JSON.parse(await readFile("firebase.json", "utf8"));
  const csp = (path) => hosting.headers.find(rule => rule.source === path)
    .headers.find(header => header.key === "Content-Security-Policy").value;
  const intake = "https://browser-intake-datadoghq.eu";
  assert.equal(csp("/"), csp("**").replace("connect-src 'self'", "connect-src 'self' " + intake));
  assert.deepEqual(hosting.headers.filter(rule => JSON.stringify(rule).includes(intake))
    .map(rule => rule.source), ["/"]);
});
