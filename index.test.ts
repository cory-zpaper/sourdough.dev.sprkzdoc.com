import { describe, test, expect } from "bun:test";
import app from "./index";

// Helper function to make requests to the app
const makeRequest = (path: string, options: RequestInit = {}) => {
  return app.handle(new Request(`http://localhost${path}`, options));
};

describe("API Endpoints", () => {
  describe("GET /", () => {
    test("should return HTML landing page", async () => {
      const response = await makeRequest("/");

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");

      const html = await response.text();
      expect(html).toContain("My Bun API");
      expect(html).toContain("Built with Bun + ElysiaJS");
      expect(html).toContain("/openapi");
      expect(html).toContain("/health");
    });

    test("should include version in landing page", async () => {
      const response = await makeRequest("/");
      const html = await response.text();

      // Should contain version badge
      expect(html).toContain("version");
    });
  });

  describe("GET /health", () => {
    test("should return healthy status", async () => {
      const response = await makeRequest("/health");

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");

      const data = await response.json();
      expect(data).toHaveProperty("status", "healthy");
      expect(data).toHaveProperty("version");
      expect(data).toHaveProperty("timestamp");
    });

    test("should return valid ISO timestamp", async () => {
      const response = await makeRequest("/health");
      const data = await response.json();

      // Verify timestamp is valid ISO string
      const timestamp = new Date(data.timestamp);
      expect(timestamp.toISOString()).toBe(data.timestamp);
    });

    test("should return version from environment or default", async () => {
      const response = await makeRequest("/health");
      const data = await response.json();

      expect(typeof data.version).toBe("string");
      expect(data.version.length).toBeGreaterThan(0);
    });
  });

  describe("GET /api/hello", () => {
    test("should return default greeting", async () => {
      const response = await makeRequest("/api/hello");

      expect(response.status).toBe(200);
      const data = await response.json();

      expect(data).toHaveProperty("message", "Hello, World!");
      expect(data).toHaveProperty("timestamp");
    });

    test("should greet custom name from query param", async () => {
      const response = await makeRequest("/api/hello?name=Bun");
      const data = await response.json();

      expect(data.message).toBe("Hello, Bun!");
    });

    test("should handle URL encoded names", async () => {
      const response = await makeRequest("/api/hello?name=John%20Doe");
      const data = await response.json();

      expect(data.message).toBe("Hello, John Doe!");
    });

    test("should handle special characters in name", async () => {
      const response = await makeRequest("/api/hello?name=Alice%26Bob");
      const data = await response.json();

      expect(data.message).toContain("Alice");
    });

    test("should return valid timestamp", async () => {
      const response = await makeRequest("/api/hello");
      const data = await response.json();

      const timestamp = new Date(data.timestamp);
      expect(timestamp.toISOString()).toBe(data.timestamp);
    });
  });

  describe("POST /api/echo", () => {
    test("should echo back simple JSON body", async () => {
      const body = { message: "Hello", value: 42 };
      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      expect(response.status).toBe(200);
      const data = await response.json();

      expect(data).toHaveProperty("received");
      expect(data.received).toEqual(body);
      expect(data).toHaveProperty("timestamp");
    });

    test("should handle complex nested objects", async () => {
      const body = {
        user: {
          name: "John",
          age: 30,
          preferences: {
            theme: "dark",
            notifications: true,
          },
        },
        tags: ["test", "api", "echo"],
      };

      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      expect(data.received).toEqual(body);
      expect(data.received.user.preferences.theme).toBe("dark");
      expect(data.received.tags).toHaveLength(3);
    });

    test("should handle empty object", async () => {
      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const data = await response.json();
      expect(data.received).toEqual({});
    });

    test("should handle arrays", async () => {
      const body = [1, 2, 3, 4, 5];
      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await response.json();
      expect(data.received).toEqual(body);
    });

    test("should return valid timestamp", async () => {
      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ test: true }),
      });

      const data = await response.json();
      const timestamp = new Date(data.timestamp);
      expect(timestamp.toISOString()).toBe(data.timestamp);
    });
  });

  describe("OpenAPI Documentation", () => {
    test("GET /openapi should return HTML documentation page", async () => {
      const response = await makeRequest("/openapi");

      expect(response.status).toBe(200);
      // Scalar UI should return HTML
      const contentType = response.headers.get("content-type");
      expect(contentType).toContain("text/html");
    });

    test("GET /openapi/json should return OpenAPI spec", async () => {
      const response = await makeRequest("/openapi/json");

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/json");

      const spec = await response.json();

      // Verify OpenAPI structure
      expect(spec).toHaveProperty("openapi");
      expect(spec).toHaveProperty("info");
      expect(spec).toHaveProperty("paths");

      // Verify API info
      expect(spec.info.title).toBe("My Bun API");
      expect(spec.info.description).toBe("A minimal Bun + Elysia REST API");

      // Verify all endpoints are documented
      expect(spec.paths).toHaveProperty("/");
      expect(spec.paths).toHaveProperty("/health");
      expect(spec.paths).toHaveProperty("/api/hello");
      expect(spec.paths).toHaveProperty("/api/echo");
    });

    test("OpenAPI spec should have correct tags", async () => {
      const response = await makeRequest("/openapi/json");
      const spec = await response.json();

      expect(spec.tags).toBeDefined();
      expect(spec.tags).toHaveLength(2);

      const tagNames = spec.tags.map((tag: any) => tag.name);
      expect(tagNames).toContain("System");
      expect(tagNames).toContain("Example");
    });

    test("OpenAPI spec should document health endpoint correctly", async () => {
      const response = await makeRequest("/openapi/json");
      const spec = await response.json();

      const healthEndpoint = spec.paths["/health"];
      expect(healthEndpoint).toBeDefined();
      expect(healthEndpoint.get).toBeDefined();
      expect(healthEndpoint.get.summary).toBe("Health check");
      expect(healthEndpoint.get.tags).toContain("System");
    });
  });

  describe("Error Handling", () => {
    test("should return 404 for non-existent routes", async () => {
      const response = await makeRequest("/api/nonexistent");

      expect(response.status).toBe(404);
    });

    test("should handle invalid JSON in POST body", async () => {
      const response = await makeRequest("/api/echo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{ invalid json",
      });

      // ElysiaJS should handle this gracefully
      expect([400, 422, 500]).toContain(response.status);
    });
  });

  describe("Headers", () => {
    test("should set correct content-type for JSON responses", async () => {
      const response = await makeRequest("/health");

      const contentType = response.headers.get("content-type");
      expect(contentType).toContain("application/json");
    });

    test("should set correct content-type for HTML responses", async () => {
      const response = await makeRequest("/");

      const contentType = response.headers.get("content-type");
      expect(contentType).toBe("text/html; charset=utf-8");
    });
  });

  describe("Performance", () => {
    test("health endpoint should respond quickly", async () => {
      const start = Date.now();
      await makeRequest("/health");
      const duration = Date.now() - start;

      // Should respond in less than 100ms
      expect(duration).toBeLessThan(100);
    });

    test("should handle multiple concurrent requests", async () => {
      const requests = Array.from({ length: 10 }, () => makeRequest("/health"));

      const responses = await Promise.all(requests);

      // All requests should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });
    });
  });

  describe("Data Validation", () => {
    test("all timestamps should be in ISO 8601 format", async () => {
      const endpoints = ["/health", "/api/hello", "/api/echo"];

      for (const endpoint of endpoints) {
        const options: RequestInit = endpoint === "/api/echo"
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ test: true }),
            }
          : {};

        const response = await makeRequest(endpoint, options);
        const data = await response.json();

        expect(data.timestamp).toBeDefined();
        expect(data.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
      }
    });

    test("version should be semantic version format", async () => {
      const response = await makeRequest("/health");
      const data = await response.json();

      // Should match semver pattern (e.g., 1.0.0, 1.2.3, etc.)
      expect(data.version).toMatch(/^\d+\.\d+\.\d+$/);
    });
  });
});
