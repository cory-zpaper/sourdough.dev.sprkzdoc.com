#!/usr/bin/env bun
/**
 * OpenAPI Sync Script
 *
 * This script fetches the auto-generated OpenAPI JSON from the running server
 * and converts it to YAML format, saving it as openapi.yaml
 *
 * Usage:
 *   1. Start the API server: bun run dev (or bun run start)
 *   2. In another terminal: bun run sync-openapi
 */

const API_URL = process.env.API_URL || "http://sourdough.dev.sprkzdoc.com/";
const OUTPUT_FILE = "./openapi.yaml";

/**
 * Convert a JavaScript object to YAML format
 */
function toYAML(obj: any, indent: number = 0): string {
  const spaces = "  ".repeat(indent);

  if (obj === null || obj === undefined) {
    return "null";
  }

  if (typeof obj === "string") {
    // Check if string needs quotes (contains special chars, starts with special chars, etc.)
    if (
      obj.includes(":") ||
      obj.includes("#") ||
      obj.includes("\n") ||
      obj.startsWith(" ") ||
      obj.endsWith(" ") ||
      obj === "true" ||
      obj === "false" ||
      !isNaN(Number(obj))
    ) {
      // Escape quotes and use double quotes
      return `"${obj.replace(/"/g, '\\"')}"`;
    }
    return obj;
  }

  if (typeof obj === "number" || typeof obj === "boolean") {
    return String(obj);
  }

  if (Array.isArray(obj)) {
    if (obj.length === 0) {
      return "[]";
    }

    // Check if all items are simple primitives
    const allSimple = obj.every(
      item => typeof item === "string" || typeof item === "number" || typeof item === "boolean"
    );

    if (allSimple && obj.length <= 3) {
      // Inline format for short arrays of primitives
      return `[${obj.map(item => typeof item === "string" ? `"${item}"` : item).join(", ")}]`;
    }

    // Multi-line format
    return "\n" + obj.map(item => {
      const itemYaml = toYAML(item, indent + 1);
      if (itemYaml.startsWith("\n")) {
        return `${spaces}  -${itemYaml.slice(1)}`;
      }
      return `${spaces}  - ${itemYaml}`;
    }).join("\n");
  }

  if (typeof obj === "object") {
    const entries = Object.entries(obj);
    if (entries.length === 0) {
      return "{}";
    }

    return "\n" + entries.map(([key, value]) => {
      const valueYaml = toYAML(value, indent + 1);

      // Handle complex objects and arrays
      if (valueYaml.startsWith("\n")) {
        return `${spaces}  ${key}:${valueYaml}`;
      }

      return `${spaces}  ${key}: ${valueYaml}`;
    }).join("\n");
  }

  return String(obj);
}

async function syncOpenAPI() {
  try {
    console.log(`🔄 Fetching OpenAPI spec from ${API_URL}/openapi/json...`);

    const response = await fetch(`${API_URL}/openapi/json`);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const openapiJson = await response.json();

    console.log("✅ OpenAPI spec fetched successfully");
    console.log(`📝 Converting to YAML format...`);

    // Convert JSON to YAML
    const yamlContent = `openapi: ${openapiJson.openapi}${toYAML(
      { info: openapiJson.info, tags: openapiJson.tags, paths: openapiJson.paths },
      0
    )}`;

    // Write to file
    await Bun.write(OUTPUT_FILE, yamlContent);

    console.log(`✅ OpenAPI spec written to ${OUTPUT_FILE}`);
    console.log(`\n📊 Summary:`);
    console.log(`   - Endpoints: ${Object.keys(openapiJson.paths).length}`);
    console.log(`   - Tags: ${openapiJson.tags?.length || 0}`);
    console.log(`   - Version: ${openapiJson.info.version}`);

  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes("fetch")) {
        console.error(`\n❌ Error: Could not connect to API server at ${API_URL}`);
        console.error(`\nMake sure the server is running:`);
        console.error(`   bun run dev`);
        console.error(`\nOr set a custom API URL:`);
        console.error(`   API_URL=http://example.com bun run sync-openapi`);
      } else {
        console.error(`\n❌ Error: ${error.message}`);
      }
    } else {
      console.error(`\n❌ Unexpected error:`, error);
    }
    process.exit(1);
  }
}

// Run the sync
syncOpenAPI();
