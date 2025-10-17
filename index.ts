import { Elysia } from "elysia";
import { openapi } from "@elysiajs/openapi";

const VERSION = process.env.VERSION || "0.1.0";
const PORT = parseInt(process.env.PORT || "3000");

const app = new Elysia()
  .use(openapi({
    documentation: {
      info: {
        title: "Sourdough-API",
        version: VERSION,
        description: "API that will support PDF documents uploaded to S3, list those documents, delete theme, and manage versioning."
      },
      tags: [
        { name: "System", description: "System health and information" },
        { name: "Example", description: "Example endpoints" }
      ]
    }
  }))

  // Landing page
  .get("/", ({ request }) => {
    const host = request.headers.get('host') || 'localhost:3000';
    const protocol = request.headers.get('x-forwarded-proto') || 'http';
    const baseUrl = `${protocol}://${host}`;

    return new Response(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sourdough-API</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .container {
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            max-width: 600px;
            width: 100%;
            padding: 40px;
        }
        h1 {
            color: #667eea;
            font-size: 2rem;
            margin-bottom: 8px;
        }
        .version {
            background: #667eea;
            color: white;
            padding: 4px 12px;
            border-radius: 6px;
            font-size: 0.875rem;
            display: inline-block;
            margin-left: 8px;
        }
        p { color: #666; margin-bottom: 24px; }
        .links {
            display: grid;
            gap: 12px;
            margin-top: 24px;
        }
        .link-button {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16px 20px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            text-decoration: none;
            border-radius: 8px;
            font-weight: 600;
            transition: transform 0.2s;
        }
        .link-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
        }
        .footer {
            margin-top: 32px;
            padding-top: 24px;
            border-top: 1px solid #e0e0e0;
            text-align: center;
            color: #999;
            font-size: 0.875rem;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🚀 Sourdough-API <span class="version">v${VERSION}</span></h1>
        <p>API that will support PDF documents uploaded to S3, list those documents, delete theme, and manage versioning.</p>

        <div class="links">
            <a href="${baseUrl}/openapi" class="link-button">
                <span>📖 API Documentation (Scalar UI)</span>
                <span>→</span>
            </a>
            <a href="${baseUrl}/health" class="link-button">
                <span>❤️ Health Check</span>
                <span>→</span>
            </a>
        </div>

        <div class="footer">
            <p>Built with Bun + ElysiaJS</p>
        </div>
    </div>
</body>
</html>
    `, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }, {
    detail: {
      tags: ['System'],
      summary: 'API landing page',
      description: 'Returns an HTML landing page'
    }
  })

  // Health check endpoint
  .get("/health", () => {
    return {
      status: "healthy",
      version: VERSION,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['System'],
      summary: 'Health check',
      description: 'Check API health and version'
    }
  })

  // Example GET endpoint
  .get("/api/hello", ({ query }) => {
    const name = query.name || "World";
    return {
      message: `Hello, ${name}!`,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['Example'],
      summary: 'Hello endpoint',
      description: 'Returns a greeting message'
    }
  })

  // Example POST endpoint
  .post("/api/echo", ({ body }) => {
    return {
      received: body,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['Example'],
      summary: 'Echo endpoint',
      description: 'Echoes back the request body'
    }
  })

  .listen(PORT);

console.log(`🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`);
console.log(`📚 OpenAPI docs available at http://${app.server?.hostname}:${app.server?.port}/openapi`);
