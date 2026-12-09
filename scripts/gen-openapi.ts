import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { buildOpenApiDocument, CONTRACT_COVERAGE } from "@yyc3/contracts";

const outDir = path.resolve(process.cwd(), ".openapi");
mkdirSync(outDir, { recursive: true });
const doc = buildOpenApiDocument();
const outFile = path.join(outDir, "openapi.json");
writeFileSync(outFile, JSON.stringify(doc, null, 2), "utf8");

console.log(`openapi: ${outFile}`);
console.log(`paths: ${Object.keys(doc.paths as object).length}`);
console.log(`contract coverage: ${CONTRACT_COVERAGE.covered}/${CONTRACT_COVERAGE.total}`);
