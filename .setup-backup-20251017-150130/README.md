# Bun-Intended: Minimal Bun + Elysia API Starter

A minimal, production-ready starter template for building REST APIs with Bun and ElysiaJS. Includes Docker containerization, OpenAPI documentation, and AWS ECS deployment scripts.

## 🚀 Getting Started

### Option 1: Use as GitHub Template (Recommended)

Click the **"Use this template"** button at the top of the [GitHub repository](https://github.com/zpaper-com/bun-intended) to create your own project.

### Option 2: Clone and Setup

```bash
# Clone the repository
git clone https://github.com/zpaper-com/bun-intended.git my-project
cd my-project

# Install dependencies
bun install

# Run the interactive setup wizard
./setup.sh

# Start development
bun run dev
```

### Option 3: Manual Clone

```bash
# Clone without git history
git clone --depth 1 https://github.com/zpaper-com/bun-intended.git my-project
cd my-project
rm -rf .git
git init

# Install and start
bun install
bun run dev
```

## Example: Creating a "Sourdough" API

Here's a complete walkthrough of using this template to create a new project called "sourdough":

```bash
# 1. Clone the template
git clone https://github.com/zpaper-com/bun-intended.git sourdough
cd sourdough

# 2. Install dependencies
bun install

# 3. Run the interactive setup wizard
./setup.sh
```

**During setup, you'll be prompted:**
```
🚀 Bun + Elysia API Starter Setup

What is your project name? (default: my-bun-api)
> sourdough

Brief description of your project
> API for managing sourdough starter recipes and baking schedules

Initial version (default: 1.0.0)
> 0.1.0

API title (for OpenAPI docs) (default: sourdough)
> Sourdough API

Configure AWS deployment settings now? (y/n)
> n
```

**After setup completes:**
```bash
# 4. Start development
bun run dev

# Your API is now running at http://localhost:3000
# - Landing page shows "🚀 Sourdough API v0.1.0"
# - Health check: http://localhost:3000/health
# - API docs: http://localhost:3000/openapi
```

**Add your first custom endpoint:**
```bash
# Edit index.ts and add:
.get("/api/recipes", () => {
  return {
    recipes: [
      { id: 1, name: "Classic Sourdough", hydration: 75 },
      { id: 2, name: "Whole Wheat", hydration: 80 }
    ]
  };
}, {
  detail: {
    tags: ['Recipes'],
    summary: 'List recipes',
    description: 'Get all sourdough recipes'
  }
})

# Run tests to make sure everything works
bun test

# Commit your changes
git add .
git commit -m "feat: add recipes endpoint"
```

**Result:** You now have a fully functional, tested API called "sourdough" ready for development!

## Features

✅ **Bun Runtime** - Ultra-fast JavaScript runtime with native TypeScript support
✅ **ElysiaJS** - Ergonomic web framework with excellent performance
✅ **OpenAPI Documentation** - Auto-generated API docs with Scalar UI
✅ **Docker Ready** - Production-optimized Dockerfile included
✅ **AWS ECS Deployment** - Ready-to-use deployment script
✅ **Type Safe** - Full TypeScript support out of the box
✅ **Hot Reload** - Built-in watch mode for development
✅ **Test Suite** - Comprehensive tests with Bun's built-in test runner (27 tests)
✅ **Git Hooks** - Pre-commit hooks with Husky to ensure tests pass before commits

## Quick Start

### Local Development

```bash
# Install Bun (if not already installed)
curl -fsSL https://bun.sh/install | bash

# Install dependencies
bun install

# Run in development mode (with hot reload)
bun run dev

# Or run in production mode
bun run start
```

**Access the API:**
- Landing page: http://localhost:3000
- Health check: http://localhost:3000/health
- API docs: http://localhost:3000/openapi
- Example endpoint: http://localhost:3000/api/hello?name=World

### Docker

```bash
# Build image
docker build -t my-bun-api:1.0.0 .

# Run container
docker run -d -p 3000:3000 --name my-api my-bun-api:1.0.0

# Test
curl http://localhost:3000/health
```

### Testing

Run the comprehensive test suite using Bun's built-in test runner:

```bash
# Run all tests
bun test

# Run tests in watch mode (re-run on file changes)
bun run test:watch
```

**Test Suite Includes:**
- ✅ All API endpoints (/, /health, /api/hello, /api/echo)
- ✅ OpenAPI documentation generation (/openapi, /openapi/json)
- ✅ Request validation and query parameters
- ✅ Response format validation (JSON, HTML)
- ✅ Error handling (404s, invalid JSON)
- ✅ Performance benchmarks
- ✅ Concurrent request handling
- ✅ ISO 8601 timestamp validation
- ✅ Semantic version validation

**Coverage:** 27 tests with 75+ assertions

**Example Test Output:**
```
bun test v1.3.0

index.test.ts:
✓ API Endpoints > GET / > should return HTML landing page
✓ API Endpoints > GET /health > should return healthy status
✓ API Endpoints > GET /api/hello > should greet custom name from query param
✓ API Endpoints > POST /api/echo > should handle complex nested objects
✓ API Endpoints > OpenAPI Documentation > GET /openapi/json should return OpenAPI spec
... 22 more tests

27 pass
0 fail
75 expect() calls
Ran 27 tests across 1 file. [146.00ms]
```

**Writing Your Own Tests:**

Create test files with `.test.ts` extension:

```typescript
import { describe, test, expect } from "bun:test";
import app from "./index";

describe("My Custom Endpoint", () => {
  test("should return data", async () => {
    const response = await app.handle(
      new Request("http://localhost/api/myendpoint")
    );

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toHaveProperty("result");
  });
});
```

### Git Hooks (Pre-commit)

The project includes **Husky** pre-commit hooks that automatically run tests before allowing commits. This ensures code quality and prevents breaking changes from being committed.

**How it works:**
- When you run `git commit`, Husky automatically runs `bun test`
- If all tests pass ✅, the commit proceeds
- If any test fails ❌, the commit is blocked

**Setup for new contributors:**
```bash
# Hooks are automatically installed when running:
bun install

# This runs the "prepare" script which configures Husky
```

**Bypassing hooks (use sparingly):**
```bash
# Only use when absolutely necessary (e.g., WIP commits)
git commit --no-verify -m "WIP: work in progress"
```

**Disabling hooks entirely:**
```bash
# Remove prepare script from package.json
# Or set HUSKY=0 environment variable
export HUSKY=0
```

**Hook configuration:**
- Pre-commit hook: `.husky/pre-commit`
- Modify this file to add additional checks (linting, formatting, etc.)

## Customizing for Your Project

### Option 1: Interactive Setup (Recommended)

The easiest way to customize this template for your project is to run the interactive setup script:

```bash
./setup.sh
```

**What it does:**
- ✅ Prompts for project name, description, and version
- ✅ Optionally configures AWS deployment settings
- ✅ Updates all files automatically (package.json, index.ts, deploy.sh, README.md)
- ✅ Creates timestamped backups of all modified files
- ✅ Optionally reinitializes git repository
- ✅ Installs dependencies with Bun

**The script will ask you for:**
1. Project name (lowercase, hyphens allowed)
2. Project description
3. Initial version number
4. API title for OpenAPI docs
5. (Optional) AWS configuration for ECS deployment
   - AWS Account ID and Region
   - **Environment** (dev/staging/prod)
   - **Route53 Domain** (e.g., `api.dev.sprkzdoc.com`)
   - ECS cluster, service, and task family names
   - IAM role ARNs

**Example:**
```
🚀 Bun + Elysia API Starter Setup

What is your project name? (default: my-bun-api)
> awesome-api

Brief description of your project
> An awesome API for managing tasks

Initial version (default: 1.0.0)
> 0.1.0
```

All original files are backed up to `.setup-backup-<timestamp>/` before any changes are made.

#### Customizing Setup Defaults

You can customize the default values used by the setup script by editing `.setup-defaults`:

```bash
# Edit the defaults file
nano .setup-defaults

# Common customizations:
DEFAULT_PROJECT_NAME="my-company-api"
DEFAULT_PROJECT_DESCRIPTION="Company API template"
DEFAULT_PROJECT_VERSION="0.1.0"
DEFAULT_AWS_REGION="us-east-1"
DEFAULT_AWS_ACCOUNT_ID="987654321098"
```

**Infrastructure-Aware Defaults:**

The included `.setup-defaults` file is pre-configured for the **sprkzdoc infrastructure** (described in [INFRASTRUCTURE.md](INFRASTRUCTURE.md)):
- AWS Region: `us-west-2`
- Environment: `dev`
- Base Domain: `sprkzdoc.com` (constructs URLs like `{service}.dev.sprkzdoc.com`)
- Project naming: `sprkzdoc-api`
- ECS Cluster: `sprkzdoc-dev-cluster`
- References to RDS MySQL, ElastiCache Redis, and S3 buckets

**Use cases:**
- **Company Templates**: Set organization-specific defaults (AWS account, region, naming conventions)
- **Project Families**: Create default patterns for related projects
- **Team Standards**: Enforce team conventions for project structure
- **Infrastructure Integration**: Align with existing AWS resources

**How it works:**
- Setup script checks for `.setup-defaults` at startup
- If found, uses values from the file
- If not found or values are empty, uses built-in defaults
- Supports both static values and empty values (to use dynamic patterns)
- Includes reference documentation for additional infrastructure resources (RDS, Redis, S3)

**Example for a company template:**
```bash
# .setup-defaults
DEFAULT_PROJECT_NAME="acme-api"
DEFAULT_PROJECT_DESCRIPTION="ACME Corp API Service"
DEFAULT_PROJECT_VERSION="0.1.0"
DEFAULT_AWS_ACCOUNT_ID="123456789012"
DEFAULT_AWS_REGION="us-west-2"
DEFAULT_CLUSTER_NAME="acme-prod-cluster"
DEFAULT_SERVICE_NAME=""  # Empty = use project-name-service pattern
```

**Note:** The `.setup-defaults` file also includes reference documentation for available infrastructure resources (database, cache, storage) that you can integrate into your API. See the file comments for details.

### Option 2: Manual Customization

If you prefer to customize manually:

#### 1. Update Project Information

**File: `package.json`**
```json
{
  "name": "my-awesome-api",           // ← Change project name
  "version": "1.0.0",                 // ← Update version
  "description": "My awesome API"     // ← Update description
}
```

#### 2. Customize the API

**File: `index.ts`**

**Update branding (3 places):**
```typescript
const app = new Elysia()
  .use(openapi({
    documentation: {
      info: {
        title: "My Awesome API",          // ← Change API title
        version: VERSION,
        description: "What my API does"   // ← Update description
      },
      tags: [
        { name: "Users", description: "User management" },     // ← Add your tags
        { name: "Products", description: "Product catalog" }
      ]
    }
  }))
```

**Update landing page HTML:**
```html
<!-- Find and update the title tag -->
<title>My Awesome API</title>

<!-- Update the heading -->
<h1>🚀 My Awesome API <span class="version">v${VERSION}</span></h1>
<p>What my API does</p>
```

**Add your endpoints:**
```typescript
  // Your custom endpoints here
  .get("/api/users", () => {
    return { users: [] };
  }, {
    detail: {
      tags: ['Users'],
      summary: 'List users',
      description: 'Get all users'
    }
  })

  .post("/api/users", ({ body }) => {
    // Create user logic
    return { id: 1, ...body };
  }, {
    detail: {
      tags: ['Users'],
      summary: 'Create user',
      description: 'Create a new user'
    }
  })
```

#### 3. Configure AWS Deployment

**File: `deploy.sh`**

Update the configuration section at the top:

```bash
# Project Configuration
PROJECT_NAME="my-awesome-api"          # ← Your project name
VERSION="1.0.0"                        # ← Update with each release
AWS_REGION="us-west-2"                 # ← Your AWS region
AWS_ACCOUNT_ID="123456789012"          # ← Your AWS account ID

# ECS Configuration
CLUSTER_NAME="my-cluster"              # ← Your ECS cluster name
SERVICE_NAME="my-api-service"          # ← Your ECS service name
TASK_FAMILY="my-api-task"              # ← Your task definition family

# IAM Roles
TASK_EXECUTION_ROLE="arn:aws:iam::${AWS_ACCOUNT_ID}:role/ecsTaskExecutionRole"
TASK_ROLE="arn:aws:iam::${AWS_ACCOUNT_ID}:role/my-ecs-task-role"

# CloudWatch Logs
LOG_GROUP="/ecs/${PROJECT_NAME}"       # ← Your log group name
```

**After first deployment, add your ALB endpoint:**
```bash
# Near the end of deploy.sh, uncomment and update:
ALB_ENDPOINT="my-alb-123456.us-west-2.elb.amazonaws.com"
curl -s https://${ALB_ENDPOINT}/health | jq
```

#### 4. Add Environment Variables

**For local development:**
```bash
# Create .env file
echo "PORT=3000" > .env
echo "VERSION=1.0.0" >> .env
echo "DATABASE_URL=your-database-url" >> .env
```

**For production (in deploy.sh):**
```bash
# Add to the environment array in task definition:
{
  "name": "DATABASE_URL",
  "value": "your-production-database-url"
}

# Or use Secrets Manager:
"secrets": [
  {
    "name": "DATABASE_PASSWORD",
    "valueFrom": "arn:aws:secretsmanager:region:account:secret:name"
  }
]
```

#### 5. Add Dependencies

**For databases:**
```bash
# MySQL with Bun's native driver (no external packages needed!)
# Just import: import { SQL } from "bun";

# PostgreSQL
bun add postgres

# Redis
bun add ioredis

# MongoDB
bun add mongodb
```

**For validation:**
```bash
bun add @elysia/validation
```

**For authentication:**
```bash
bun add @elysia/jwt
bun add @elysia/bearer
```

## Project Structure

```
bun-intended/
├── index.ts           # Main application file - ADD YOUR ENDPOINTS HERE
├── index.test.ts      # Test suite - 27 tests covering all endpoints
├── package.json       # Dependencies and scripts - UPDATE PROJECT NAME
├── Dockerfile         # Production Docker image - Usually no changes needed
├── deploy.sh          # AWS deployment script - CONFIGURE FOR YOUR AWS SETUP
├── setup.sh           # Interactive setup wizard for customization
├── .setup-defaults    # Default values for setup script - CUSTOMIZE FOR YOUR ORG
├── BUN_COMMANDS.md    # Complete Bun CLI commands reference
├── INFRASTRUCTURE.md  # Guide for integrating with AWS resources
├── .husky/            # Git hooks directory (Husky)
│   └── pre-commit     # Pre-commit hook that runs tests
├── .gitignore         # Git ignore rules
└── README.md          # This file
```

## API Endpoints

### System Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Landing page with links |
| GET | `/health` | Health check endpoint |
| GET | `/openapi` | Interactive API documentation |
| GET | `/openapi/json` | OpenAPI specification (JSON) |

### Example Endpoints (replace with your own)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/hello?name=World` | Returns greeting message |
| POST | `/api/echo` | Echoes back request body |

## Deployment

### Prerequisites

1. **AWS Setup:**
   - ECS cluster created
   - ECR repository created
   - VPC with public/private subnets
   - Application Load Balancer
   - Security groups configured
   - IAM roles created (`ecsTaskExecutionRole` and task role)
   - CloudWatch log group created

2. **Local Setup:**
   - AWS CLI configured (`aws configure`)
   - Docker installed
   - Appropriate IAM permissions

### Deploy to AWS ECS

```bash
# 1. Update deploy.sh with your AWS configuration (see above)

# 2. Run deployment
./deploy.sh
```

**Deployment process:**
1. Builds Docker image
2. Pushes to ECR
3. Registers new ECS task definition
4. Updates ECS service
5. Waits for deployment to complete (~90 seconds)
6. Tests health endpoint (automatically if Route53 domain configured)

### Route53 Domain Configuration

The setup wizard supports automatic domain configuration for services:

**How it works:**
1. Setup asks for environment (dev/staging/prod)
2. Setup asks for base domain (e.g., `sprkzdoc.com`)
3. Setup asks for service subdomain (e.g., `api`)
4. Full domain is constructed: `{subdomain}.{environment}.{base_domain}`
   - Example: `api.dev.sprkzdoc.com`

**Configuration in deploy.sh:**
```bash
# Project Configuration
ENVIRONMENT="dev"
SERVICE_DOMAIN="api.dev.sprkzdoc.com"
```

**Deployment script behavior:**
- If `SERVICE_DOMAIN` is configured, `deploy.sh` automatically tests the health endpoint
- If not configured, deployment completes but you need to manually test

**Prerequisites:**
- Route53 hosted zone for your base domain (e.g., `sprkzdoc.com`)
- DNS record pointing subdomain to ALB (e.g., `api.dev.sprkzdoc.com` → ALB DNS)
- ACM certificate for `*.{environment}.{base_domain}` or specific subdomain
- ALB listener configured for HTTPS with certificate

**Example DNS setup:**
```bash
# Route53 A Record (Alias)
api.dev.sprkzdoc.com → my-alb-123456.us-west-2.elb.amazonaws.com

# Or CNAME Record
api.dev.sprkzdoc.com → my-alb-123456.us-west-2.elb.amazonaws.com
```

### Update Version

When making changes:

1. Update version in `package.json`
2. Update `VERSION` in `deploy.sh`
3. Run `./deploy.sh`

## Development Tips

### Hot Reload

```bash
# Bun has built-in watch mode
bun run dev

# Any changes to index.ts will automatically reload
```

### Testing Endpoints

```bash
# Health check
curl http://localhost:3000/health

# GET with query params
curl http://localhost:3000/api/hello?name=Bun

# POST with JSON body
curl -X POST http://localhost:3000/api/echo \
  -H "Content-Type: application/json" \
  -d '{"message":"Hello"}'

# View API docs in browser
open http://localhost:3000/openapi
```

### Debugging

```bash
# View logs in development
bun run dev

# View Docker logs
docker logs -f my-api

# View ECS logs
aws logs tail /ecs/my-api --follow --region us-west-2
```

## Adding Common Features

### Database Connection (MySQL)

```typescript
import { SQL } from "bun";

// Bun has native MySQL support!
const db = new SQL(process.env.DATABASE_URL);

app.get("/api/users", async () => {
  const users = await db`SELECT * FROM users`;
  return Array.from(users);
});
```

### Redis Caching

```typescript
import Redis from "ioredis";

const redis = new Redis({
  host: process.env.REDIS_HOST,
  port: 6379
});

app.get("/api/cached", async () => {
  const cached = await redis.get("key");
  if (cached) return JSON.parse(cached);

  const data = { message: "Fresh data" };
  await redis.setex("key", 300, JSON.stringify(data));
  return data;
});
```

### Request Validation

```typescript
import { t } from "elysia";

app.post("/api/users", ({ body }) => {
  return { created: body };
}, {
  body: t.Object({
    name: t.String({ minLength: 1, maxLength: 100 }),
    email: t.String({ format: "email" }),
    age: t.Number({ minimum: 0, maximum: 150 })
  })
});
```

### CORS

```typescript
import { cors } from "@elysiajs/cors";

const app = new Elysia()
  .use(cors({
    origin: ["https://yourdomain.com"],
    credentials: true
  }))
  // ... rest of your app
```

### JWT Authentication

```typescript
import { jwt } from "@elysiajs/jwt";
import { bearer } from "@elysiajs/bearer";

const app = new Elysia()
  .use(jwt({
    name: "jwt",
    secret: process.env.JWT_SECRET!
  }))
  .use(bearer())

  .post("/login", async ({ jwt, body }) => {
    // Verify credentials...
    const token = await jwt.sign({ userId: 1 });
    return { token };
  })

  .get("/protected", async ({ jwt, bearer }) => {
    const profile = await jwt.verify(bearer);
    if (!profile) throw new Error("Unauthorized");
    return { user: profile };
  });
```

## Performance Optimization

### Connection Pooling

```typescript
class ConnectionPool {
  // Implement connection pooling for your database
  // See the hello.dev.sprkzdoc.com example for full implementation
}
```

### Caching Strategy

```typescript
// Implement cache-first pattern
const cacheKey = `products:${id}`;
const cached = await redis.get(cacheKey);
if (cached) return JSON.parse(cached);

const data = await db`SELECT * FROM products WHERE id = ${id}`;
await redis.setex(cacheKey, 300, JSON.stringify(data));
return data;
```

### Response Compression

```typescript
import { compression } from "@elysiajs/compression";

const app = new Elysia()
  .use(compression())
  // ... rest of your app
```

## Production Checklist

Before deploying to production:

- [ ] Update all configuration values in `deploy.sh`
- [ ] Set production environment variables
- [ ] Configure CloudWatch alarms
- [ ] Set up auto-scaling policies
- [ ] Configure HTTPS with ACM certificate
- [ ] Set up DNS with Route 53
- [ ] Enable access logs on ALB
- [ ] Configure WAF rules (if needed)
- [ ] Set up CI/CD pipeline
- [ ] Document your API endpoints
- [ ] Add monitoring and alerting
- [ ] Configure backup strategy (if using databases)
- [ ] Set up error tracking (Sentry, etc.)

## Troubleshooting

### Docker permission denied
```bash
# Add user to docker group
sudo usermod -aG docker $USER
# Log out and back in
```

### ECS task fails to start
```bash
# Check CloudWatch logs
aws logs tail /ecs/my-api --follow --region us-west-2

# Check ECS events
aws ecs describe-services \
  --cluster my-cluster \
  --services my-api-service \
  --query 'services[0].events[0:5]'
```

### Health check fails
```bash
# Check security groups allow ALB → ECS on port 3000
# Verify health check path is correct (/health)
# Check CloudWatch logs for application errors
```

## Using with Existing Infrastructure

If you have existing AWS infrastructure (RDS, ElastiCache, S3), see **[INFRASTRUCTURE.md](INFRASTRUCTURE.md)** for:
- Complete guide to integrating MySQL/RDS
- Redis/ElastiCache caching examples
- S3 bucket usage patterns
- Secrets Manager integration
- Full working examples with connection pooling and cache-aside patterns

The infrastructure guide is based on the `infra.sprkzdoc.com` Terraform project and includes production-ready code examples.

## Resources

- [Bun Documentation](https://bun.sh/docs)
- [Bun Commands Reference](BUN_COMMANDS.md) - Complete CLI command reference
- [ElysiaJS Documentation](https://elysiajs.com/)
- [AWS ECS Documentation](https://docs.aws.amazon.com/ecs/)
- [Docker Documentation](https://docs.docker.com/)
- [Infrastructure Guide](INFRASTRUCTURE.md) - MySQL, Redis, S3 integration examples

## License

MIT - Feel free to use this template for any project!

## Credits

Based on the battle-tested hello.dev.sprkzdoc.com deployment that achieved:
- 99.9% cache hit rate
- 400 req/s sustained throughput
- 0% error rate under load
- 2 minute deployment time
- <30% infrastructure utilization at peak

Built with ❤️ using Bun + ElysiaJS
