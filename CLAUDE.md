# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a minimal Bun + Elysia API starter template designed to be copied and customized for new projects. It provides a production-ready foundation with OpenAPI documentation, Docker containerization, and AWS ECS deployment scripts.

**Key Philosophy**: This is a starter template, not a framework. Users copy this to create new projects and customize it for their needs in ~5 minutes.

## Development Commands

```bash
# Development with hot reload
bun run dev

# Production mode
bun run start

# Install dependencies
bun install
```

## Docker Commands

```bash
# Build image
docker build -t <project-name>:<version> .

# Run container
docker run -d -p 3000:3000 --name <container-name> <project-name>:<version>

# Test
curl http://localhost:3000/health
```

## Deployment

```bash
# Deploy to AWS ECS (requires AWS CLI configured)
./deploy.sh
```

**Important**: `deploy.sh` requires customization before first use (AWS account ID, region, cluster name, etc. on lines 9-27).

## Architecture

### Single-File Application Structure

The entire API is contained in `index.ts` (~180 lines). This is intentional for simplicity:

1. **ElysiaJS App** - Web framework with OpenAPI plugin
2. **Route Definitions** - All routes defined inline with `.get()` and `.post()` methods
3. **OpenAPI Metadata** - Each route has `detail` object with tags, summary, description
4. **Landing Page** - Embedded HTML in root `/` route
5. **Version Management** - `VERSION` env var used throughout (health check, landing page, deployment)

### Key Design Patterns

**Route Definition Pattern**:
```typescript
.get("/path", ({ query, body, request }) => {
  return { data: "response" };
}, {
  detail: {
    tags: ['TagName'],
    summary: 'Short description',
    description: 'Longer description'
  }
})
```

**Landing Page Pattern**: Full HTML embedded in route handler, uses template literals with `VERSION` and dynamic `baseUrl`. Returns `new Response()` with HTML content-type.

**Health Check Pattern**: Returns JSON with `status`, `version`, and `timestamp`. Used by deployment script and ALB health checks.

### Docker Build Strategy

The Dockerfile uses a multi-step approach optimized for Bun:
1. Copy package files first (enables layer caching)
2. Run `bun install --production` (excludes dev dependencies)
3. Copy application code
4. Use `oven/bun:1.3` official image
5. Expose port 3000, run with `bun run index.ts`

### AWS ECS Deployment Flow

The `deploy.sh` script automates the entire deployment:
1. ECR login
2. Docker build (times the build)
3. Tag image with version + latest
4. Push to ECR (times the push)
5. Register new ECS task definition (inline JSON)
6. Update ECS service with force-new-deployment
7. Wait 90 seconds for rolling deployment
8. Reports total deployment time

**Task Definition Specs**:
- Fargate with 256 CPU / 512 MB memory
- awsvpc network mode
- CloudWatch Logs integration
- Environment variables: `NODE_ENV`, `PORT`, `VERSION`

## Common Modification Patterns

When helping users customize this template, they typically need to:

1. **Update Project Metadata**:
   - `package.json`: name, version, description
   - `index.ts:11-13`: OpenAPI title and description
   - `index.ts:102`: Landing page heading
   - `deploy.sh:9-27`: AWS configuration

2. **Add New Endpoints**:
   - Insert after line 175 (before `.listen()`)
   - Follow the route definition pattern above
   - Add appropriate tags to OpenAPI metadata
   - Consider adding new tag definitions in OpenAPI configuration (line 15-18)

3. **Add Dependencies**:
   - Use `bun add <package>` (not npm/yarn)
   - Common additions: `ioredis`, `@elysiajs/cors`, `@elysiajs/jwt`, `postgres`
   - Bun has native MySQL support via `import { SQL } from "bun"` (no package needed)

4. **Environment Variables**:
   - Local: Create `.env` file (already in .gitignore)
   - Production: Add to `deploy.sh` task definition environment array (line 86-98)
   - Access in code: `process.env.VARIABLE_NAME`

5. **Add to Landing Page**:
   - Modify embedded HTML in index.ts:28-124
   - Maintain gradient background and card layout style
   - Add new links following the `.link-button` pattern

## Important Constraints

- **No Test Framework**: This is a minimal starter. Users add testing libraries as needed.
- **No Separate Config Files**: Everything in index.ts for simplicity. Users can refactor if needed.
- **No ORM/Database Layer**: Template is database-agnostic. Users add their preferred solution.
- **No Authentication**: Users add authentication packages (@elysiajs/jwt, @elysiajs/bearer) as needed.
- **Single File Architecture**: Do not suggest splitting into multiple files unless user explicitly wants to scale beyond the starter template scope.

## Port Configuration

- **Default Port**: 3000 (hardcoded in Dockerfile, configurable via PORT env var)
- **Docker**: EXPOSE 3000
- **ECS**: containerPort 3000, mapped to ALB target group
- **Local**: Configurable via `PORT=<port> bun run dev`

## Version Management

- Version is set in three places and should be kept in sync:
  1. `package.json:3` - "version" field
  2. `deploy.sh:10` - VERSION variable
  3. `Dockerfile:17` - ENV VERSION (optional, overridden by deploy.sh)
- The deployment script injects VERSION into the task definition
- The health check endpoint returns the current version
- The landing page displays the version in a badge

## AWS Infrastructure Requirements

Before deployment works, users need these AWS resources (not included in template):
- ECS Cluster
- ECR Repository
- VPC with subnets (public/private)
- Application Load Balancer with target group
- Security groups (ALB → ECS on port 3000)
- IAM roles: `ecsTaskExecutionRole` and a task role
- CloudWatch log group (path: `/ecs/<project-name>`)

## Key Files Reference

- `index.ts:179` - Application starts listening here
- `index.ts:23-131` - Landing page route handler
- `index.ts:134-146` - Health check endpoint (critical for deployment)
- `deploy.sh:66-112` - ECS task definition template
- `Dockerfile:6` - Production dependencies installation
- `package.json:7-8` - Script definitions

## Testing Endpoints

```bash
# Landing page
curl http://localhost:3000

# Health check (used by ALB)
curl http://localhost:3000/health

# OpenAPI docs
curl http://localhost:3000/openapi/json
# or visit http://localhost:3000/openapi in browser

# Example endpoints
curl "http://localhost:3000/api/hello?name=World"
curl -X POST http://localhost:3000/api/echo -H "Content-Type: application/json" -d '{"test":"data"}'
```

## OpenAPI Documentation

- Auto-generated via `@elysiajs/openapi` plugin
- Interactive UI provided by Scalar (default renderer)
- Access at `/openapi` (HTML) or `/openapi/json` (JSON spec)
- Each route's `detail` object populates the OpenAPI spec
- Tags group related endpoints in the documentation UI
