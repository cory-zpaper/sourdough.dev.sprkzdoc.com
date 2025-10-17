# Bun-Intended Starter Template

## What This Is

A minimal, production-ready Bun + Elysia API starter template that you can copy and customize for new projects in minutes.

## What's Included

### Core Files (7 files total)

1. **`package.json`** - Project metadata and dependencies
2. **`index.ts`** - Main application with example endpoints
3. **`Dockerfile`** - Production-ready container image
4. **`deploy.sh`** - AWS ECS deployment script with timing
5. **`.gitignore`** - Standard ignore rules for Bun projects
6. **`README.md`** - Comprehensive documentation (12KB)
7. **`QUICKSTART.md`** - 5-minute setup guide

### Features

✅ **Bun Runtime** - Ultra-fast JavaScript runtime
✅ **ElysiaJS** - High-performance web framework
✅ **OpenAPI Docs** - Auto-generated with Scalar UI
✅ **Docker Ready** - Optimized production Dockerfile
✅ **AWS ECS Deploy** - Complete deployment script
✅ **Hot Reload** - Built-in watch mode for development
✅ **Type Safe** - Full TypeScript support
✅ **Production Tested** - Based on 400 req/s deployment

### Included Endpoints

- `GET /` - Beautiful landing page
- `GET /health` - Health check with version
- `GET /openapi` - Interactive API documentation
- `GET /api/hello?name=World` - Example GET endpoint
- `POST /api/echo` - Example POST endpoint

## How to Use

### For a New Project

```bash
# 1. Copy template
cp -r ~/bun-intended ~/my-new-api
cd ~/my-new-api

# 2. Update 4 things (5 minutes):
#    - package.json: name & description
#    - deploy.sh: AWS configuration
#    - index.ts: API title & landing page
#    - index.ts: Replace example endpoints with yours

# 3. Test locally
bun install
bun run dev

# 4. Deploy to AWS
./deploy.sh
```

### What to Change

**Required (5 minutes):**
- Project name in `package.json`
- AWS config in `deploy.sh` (lines 7-23)
- API title in `index.ts` (lines 12-14, 41)
- Add your endpoints in `index.ts`

**Optional:**
- Add database connection
- Add Redis caching
- Add authentication
- Add request validation
- Customize styling

## Deployment

### Expected Performance

Based on hello.dev.sprkzdoc.com:
- **Build time**: 2-5 seconds (Docker cached layers)
- **Push time**: 2-5 seconds (ECR layer caching)
- **Deploy time**: 90 seconds (ECS rolling update)
- **Total time**: ~2 minutes

### Production Proven

This template is based on a production deployment that achieved:
- ✅ 400 req/s sustained throughput
- ✅ 99.9% cache hit rate
- ✅ 0% error rate under load
- ✅ <30% infrastructure utilization
- ✅ 148ms average response time

## File Purposes

| File | Size | Purpose | Customize? |
|------|------|---------|-----------|
| `package.json` | 360B | Dependencies & metadata | ✅ Yes |
| `index.ts` | 4.9KB | Main application code | ✅ Yes |
| `Dockerfile` | 323B | Container image | ❌ No |
| `deploy.sh` | 4.5KB | AWS deployment | ✅ Yes |
| `.gitignore` | 150B | Git ignore rules | ❌ No |
| `README.md` | 12KB | Full documentation | 📖 Read |
| `QUICKSTART.md` | 4.1KB | 5-minute guide | 📖 Read |

## Architecture

```
┌─────────────────────────────────────────────────┐
│                                                 │
│  Bun Runtime (v1.3)                            │
│  ├── ElysiaJS Web Framework                    │
│  ├── OpenAPI Documentation                     │
│  └── Your API Endpoints                        │
│                                                 │
└─────────────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────┐
│  Docker Container (oven/bun:1.3)               │
│  ├── Production optimized                      │
│  ├── Port 3000 exposed                         │
│  └── Environment variables                     │
└─────────────────────────────────────────────────┘
                      ↓
┌─────────────────────────────────────────────────┐
│  AWS ECS Fargate                               │
│  ├── 256 CPU / 512 MB Memory                   │
│  ├── Auto-scaling ready                        │
│  ├── Application Load Balancer                 │
│  └── CloudWatch Logs                           │
└─────────────────────────────────────────────────┘
```

## Quick Reference

### Development Commands

```bash
bun install          # Install dependencies
bun run dev          # Run with hot reload
bun run start        # Run production mode
```

### Docker Commands

```bash
docker build -t my-api:1.0.0 .
docker run -p 3000:3000 my-api:1.0.0
```

### Deployment Commands

```bash
./deploy.sh          # Deploy to AWS ECS
```

### Testing Commands

```bash
curl http://localhost:3000/health
curl http://localhost:3000/api/hello?name=Bun
open http://localhost:3000/openapi
```

## Adding Features

### Database (MySQL - Native!)
```typescript
import { SQL } from "bun";
const db = new SQL(process.env.DATABASE_URL);
```

### Redis Cache
```bash
bun add ioredis
```

### Validation
```bash
bun add @elysia/validation
```

### CORS
```bash
bun add @elysiajs/cors
```

### Authentication
```bash
bun add @elysiajs/jwt @elysiajs/bearer
```

## Next Steps

1. Read `QUICKSTART.md` for 5-minute setup
2. Read `README.md` for comprehensive documentation
3. Copy template to your project directory
4. Customize for your use case
5. Deploy and ship! 🚀

## Project Stats

- **Lines of Code**: ~200 lines (index.ts)
- **Dependencies**: 2 production, 1 dev
- **Docker Image Size**: ~150MB
- **Deployment Time**: ~2 minutes
- **Setup Time**: 5 minutes

## Support

Check `README.md` for:
- Complete API examples
- Database integration
- Authentication setup
- Performance optimization
- Troubleshooting guide
- AWS infrastructure setup

## License

MIT - Use freely for any project!

---

**Built with ❤️ based on hello.dev.sprkzdoc.com**

*A production-tested, battle-hardened API that served 151,433 requests with 0% errors*
