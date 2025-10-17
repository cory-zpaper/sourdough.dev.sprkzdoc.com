# Quick Start Guide

## For a Brand New API Project

### Step 1: Copy the Template

```bash
# Copy to your new project directory
cp -r ~/bun-intended ~/my-new-api
cd ~/my-new-api
```

### Step 2: Customize Your Project

**Required changes (5 minutes):**

1. **Update `package.json`:**
   ```json
   {
     "name": "my-new-api",              // ← Your project name
     "description": "My awesome API"    // ← Your description
   }
   ```

2. **Update `deploy.sh` (lines 7-23):**
   ```bash
   PROJECT_NAME="my-new-api"           // ← Match package.json name
   AWS_ACCOUNT_ID="347277718006"       // ← Your AWS account
   CLUSTER_NAME="my-cluster"           // ← Your ECS cluster
   SERVICE_NAME="my-api-service"       // ← Your service name
   ```

3. **Update `index.ts` landing page (line 41):**
   ```typescript
   <h1>🚀 My New API <span class="version">v${VERSION}</span></h1>
   <p>Building something amazing</p>
   ```

4. **Update OpenAPI title (lines 12-14):**
   ```typescript
   title: "My New API",
   description: "What my API does"
   ```

### Step 3: Add Your Endpoints

Replace the example endpoints in `index.ts` with your own:

```typescript
// Delete or replace these:
.get("/api/hello", ...)
.post("/api/echo", ...)

// Add your endpoints:
.get("/api/users", () => {
  return { users: [] };
})

.post("/api/users", ({ body }) => {
  return { id: 1, ...body };
})
```

### Step 4: Test Locally

```bash
# Install dependencies
bun install

# Run in dev mode (hot reload)
bun run dev

# Test in browser
open http://localhost:3000
open http://localhost:3000/openapi
```

### Step 5: Deploy to AWS

```bash
# First time: Create AWS resources
# - ECS cluster
# - ECR repository
# - ALB with target group
# - Security groups
# - IAM roles

# Deploy
./deploy.sh
```

## What Each File Does

| File | Purpose | Need to Change? |
|------|---------|----------------|
| `package.json` | Project metadata | ✅ Yes - name, description |
| `index.ts` | Main application | ✅ Yes - add your endpoints |
| `Dockerfile` | Docker image | ❌ No - works out of box |
| `deploy.sh` | AWS deployment | ✅ Yes - AWS config |
| `.gitignore` | Git ignore rules | ❌ No - standard rules |
| `README.md` | Full documentation | 📖 Reference guide |

## 5-Minute Checklist

- [ ] Copy template to new directory
- [ ] Update `package.json` name
- [ ] Update `deploy.sh` AWS config
- [ ] Update landing page title in `index.ts`
- [ ] Update OpenAPI title in `index.ts`
- [ ] Add your API endpoints
- [ ] Test locally with `bun run dev`
- [ ] Deploy with `./deploy.sh`

## Common Customizations

### Add Database Connection

```typescript
import { SQL } from "bun";
const db = new SQL(process.env.DATABASE_URL);
```

### Add Redis Caching

```bash
bun add ioredis
```

```typescript
import Redis from "ioredis";
const redis = new Redis({ host: process.env.REDIS_HOST });
```

### Add Request Validation

```typescript
import { t } from "elysia";

.post("/api/users", ({ body }) => {
  return { created: body };
}, {
  body: t.Object({
    name: t.String(),
    email: t.String({ format: "email" })
  })
})
```

### Add CORS

```bash
bun add @elysiajs/cors
```

```typescript
import { cors } from "@elysiajs/cors";
app.use(cors({ origin: ["https://yourdomain.com"] }))
```

## Deployment Time

Expected deployment time: **~2 minutes**

- Build: 2-5s
- Push: 2-5s
- Deploy + Wait: 90s
- Total: 100-110s

## Success Criteria

After deployment, these should work:

✅ `curl https://your-domain.com/health` returns 200
✅ `curl https://your-domain.com/api/hello` returns JSON
✅ `https://your-domain.com/openapi` shows API docs
✅ CloudWatch logs show no errors

## Next Steps

1. **Set up CI/CD** - Automate deployments with GitHub Actions
2. **Add monitoring** - CloudWatch alarms for errors/latency
3. **Configure auto-scaling** - Scale based on request count
4. **Add caching** - Redis for frequently accessed data
5. **Set up staging** - Separate environment for testing

## Need Help?

Check the full README.md for:
- Complete API examples
- Database integration guides
- Authentication setup
- Performance optimization tips
- Troubleshooting guide
