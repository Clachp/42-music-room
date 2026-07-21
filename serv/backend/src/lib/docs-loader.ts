import { readFileSync } from "fs";
import { resolve } from "path";
import { load } from "js-yaml";

export function loadOpenAPISpec(): Record<string, any> {
  const specPath = resolve(import.meta.dir, "../docs/openapi.yaml");
  const content = readFileSync(specPath, "utf-8");
  const spec = load(content);
  return spec as Record<string, any>;
}
