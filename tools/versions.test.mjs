import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The installer shows tauri.conf.json, the binary carries Cargo.toml: bump them together.
it("package.json, tauri.conf.json and Cargo.toml have the same version", () => {
  const { version } = JSON.parse(read("package.json"));
  const cargo = read("src-tauri/Cargo.toml").match(/^version = "([^"]+)"/m)?.[1];
  expect({ tauri: JSON.parse(read("src-tauri/tauri.conf.json")).version, cargo }).toEqual({ tauri: version, cargo: version });
});
