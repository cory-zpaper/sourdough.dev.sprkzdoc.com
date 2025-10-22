# Sourdough-API

API that will support PDF documents uploaded to S3, list those documents, delete theme, and manage versioning.

Built with [Bun](https://bun.sh) and [ElysiaJS](https://elysiajs.com).

## Features

- 🚀 Fast runtime with Bun
- 📖 Auto-generated OpenAPI documentation
- 🐳 Docker containerization ready
- ☁️  AWS ECS deployment script included
- 🔄 Hot reload in development
- 💪 TypeScript support

## Quick Start

### Prerequisites

- [Bun](https://bun.sh) v1.3 or higher
- (Optional) Docker for containerization
- (Optional) AWS CLI for deployment

### Installation

```bash
# Install dependencies
bun install
```

### Development

```bash
# Run with hot reload
bun run dev
```

The API will be available at `http://sourdough.dev.sprkzdoc.com/`

### Production

```bash
# Run in production mode
bun run start
```

## Available Endpoints

- `GET /` - Landing page
- `GET /health` - Health check
- `GET /openapi` - Interactive API documentation (Scalar UI)
- `GET /openapi/json` - OpenAPI specification (JSON)
- `GET /api/hello?name=World` - Example GET endpoint
- `POST /api/echo` - Example POST endpoint

## OpenAPI Specification

The API documentation is auto-generated using the `@elysiajs/openapi` plugin.

### Syncing the OpenAPI YAML file

To keep the `openapi.yaml` file in sync with the running API:

1. **Start the API server** (in one terminal):
   ```bash
   bun run dev
   ```
Note that this step is optional and not needed for the script to run successfully. The API is already available at https://sourdough.dev.sprkzdoc.com/ and the sync-openapi script has already been updated to pull it from there.

2. **Run the sync script** (in another terminal):
   ```bash
   bun run sync-openapi
   ```

This will fetch the latest OpenAPI spec from `/openapi/json` and convert it to YAML format, overwriting `openapi.yaml`.

**When to sync:**
- After adding new endpoints
- After modifying endpoint descriptions or parameters
- Before committing API changes
- Before generating client SDKs from the OpenAPI spec

## Docker

### Build Image

```bash
docker build -t sourdough:0.1.0 .
```

### Run Container

```bash
docker run -d -p 3000:3000 --name sourdough sourdough:0.1.0
```

### Test

```bash
curl http://localhost:3000/health
```

## Deployment

### AWS ECS Deployment

The project includes a deployment script for AWS ECS:

```bash
./deploy.sh
```

**Before first deployment:**
1. Update the configuration section in `deploy.sh` (lines 9-27)
2. Ensure AWS infrastructure is set up (ECS cluster, ECR repo, VPC, ALB, etc.)
3. Configure AWS CLI credentials

## Project Structure

```
.
├── index.ts          # Main application file
├── package.json      # Dependencies and scripts
├── Dockerfile        # Docker configuration
├── deploy.sh         # AWS ECS deployment script
└── README.md         # This file
```

## Adding New Endpoints

Add new routes in `index.ts` before the `.listen()` call:

```typescript
.get("/api/myendpoint", ({ query }) => {
  return { message: "Hello!" };
}, {
  detail: {
    tags: ['MyTag'],
    summary: 'My endpoint',
    description: 'Description of what this does'
  }
})
```

## Environment Variables

- `PORT` - Server port (default: 3000)
- `VERSION` - API version (default: 0.1.0)
- `NODE_ENV` - Environment (default: development)

## License

MIT
