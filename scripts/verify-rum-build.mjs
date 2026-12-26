import { readdirSync, readFileSync } from "node:fs";

const { VITE_DD_APPLICATION_ID: app, VITE_DD_CLIENT_TOKEN: token, VITE_DD_VERSION: version } = process.env;

if (!app && !token) {
  console.log("::warning::Both Datadog browser variables are unset. The homepage RUM test is disabled.");
} else {
  if (!app || !token || !version) {
    throw new Error("Incomplete Datadog configuration. Set both browser variables and the release version.");
  }

  // Check the emitted entry, since Vite can remove the entire initialization branch.
  const html = readFileSync("dist/index.html", "utf8");
  const scripts = readdirSync("dist/assets").filter((file) => file.endsWith(".js"));
  const configured = scripts.some((file) => {
    if (!html.includes(`/assets/${file}`)) return false;
    const source = readFileSync(`dist/assets/${file}`, "utf8");
    const values = [app, token, version, "https://hemu.krd/#rum-test"];
    if (!values.every((value) => source.includes(value))) return false;
    return scripts.some((chunk) => chunk !== file && source.includes(chunk) &&
      readFileSync(`dist/assets/${chunk}`, "utf8").includes("DD_RUM"));
  });
  if (!configured) throw new Error("Missing Datadog RUM configuration or SDK in the built homepage.");
  console.log("Verified the homepage RUM test configuration and release version.");
}
