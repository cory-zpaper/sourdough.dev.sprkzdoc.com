# Deployment Guide for Sourdough UI

This document provides a quick reference for deploying the React UI to AWS ECS.

## Quick Start

```bash
./deploy.sh
```

## Architecture

```
┌─────────────────────────────────────────────────┐
│  sourdough.ui.dev.sprkzdoc.com                 │
│  (Route 53 DNS)                                 │
└────────────────┬────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────┐
│  Application Load Balancer                      │
│  - HTTPS (443)                                  │
│  - Health checks: /health                       │
└────────────────┬────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────┐
│  ECS Service: sourdough-ui-service              │
│  - Cluster: sprkzdoc-cluster-dev                │
│  - Task: sourdough-ui-task                      │
│  - Fargate: 256 CPU / 512 MB                    │
└────────────────┬────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────┐
│  Docker Container (nginx)                       │
│  - Port 80                                      │
│  - Serves React SPA                             │
│  - Static assets cached 1 year                  │
└─────────────────────────────────────────────────┘
```

## Files Created

### Dockerfile
Multi-stage build:
1. **Builder stage**: Compiles React app with npm
2. **Production stage**: Serves with nginx

### nginx.conf
- SPA routing support (React Router)
- Gzip compression
- Security headers
- Asset caching
- Health check endpoint

### deploy.sh
Automated deployment script:
- ECR login
- Docker build & push
- ECS task definition registration
- Service update with rolling deployment

### .env.production
Sets `VITE_API_URL=https://sourdough.dev.sprkzdoc.com` for API calls

### .dockerignore
Excludes unnecessary files from Docker build

## Configuration

Edit `deploy.sh` lines 9-31:

```bash
PROJECT_NAME="sourdough-ui"
VERSION="0.1.0"
ENVIRONMENT="dev"
AWS_REGION="us-west-2"
AWS_ACCOUNT_ID="347277718006"
SERVICE_DOMAIN="sourdough.ui.dev.sprkzdoc.com"
CLUSTER_NAME="sprkzdoc-cluster-dev"
SERVICE_NAME="sourdough-ui-service"
TASK_FAMILY="sourdough-ui-task"
```

## AWS Resources Required

### Before First Deployment

1. **ECR Repository**
   ```bash
   aws ecr create-repository --repository-name sourdough-ui --region us-west-2
   ```

2. **CloudWatch Log Group**
   ```bash
   aws logs create-log-group --log-group-name /ecs/sourdough-ui --region us-west-2
   ```

3. **ECS Service & Task Definition**
   - Created automatically by `deploy.sh`
   - Or create manually via AWS Console

4. **ALB Configuration**
   - Target group pointing to port 80
   - Health check path: `/health`
   - Listener rule for `sourdough.ui.dev.sprkzdoc.com`

5. **DNS (Route 53)**
   - A record: `sourdough.ui.dev.sprkzdoc.com` → ALB
   - Or CNAME if not using Route 53

6. **Security Groups**
   - ALB: Allow 443 (HTTPS) from internet
   - ECS Tasks: Allow 80 from ALB security group

## IAM Roles

### Task Execution Role
```
arn:aws:iam::347277718006:role/ecsTaskExecutionRole
```
Permissions needed:
- ECR pull images
- CloudWatch Logs write

### Task Role
```
arn:aws:iam::347277718006:role/sourdough-task-role
```
Permissions: (minimal for UI, can reuse API role)

## Deployment Process

1. **Build Docker Image**
   - Stage 1: `npm ci && npm run build`
   - Stage 2: Copy to nginx

2. **Push to ECR**
   - Tagged with version: `v0.1.0`
   - Tagged with latest: `latest`

3. **Register Task Definition**
   - Container: nginx on port 80
   - 256 CPU / 512 MB memory
   - CloudWatch logs enabled

4. **Update Service**
   - Force new deployment
   - Rolling update strategy
   - Wait 90 seconds

5. **Health Check**
   - Test `/health` endpoint
   - Returns: "healthy"

## Troubleshooting

### Build Fails
- Check Node version in Dockerfile
- Verify all dependencies in package.json
- Check `.env.production` exists

### Push to ECR Fails
- Verify ECR repository exists
- Check AWS credentials
- Ensure logged in: `aws ecr get-login-password`

### Service Not Starting
- Check CloudWatch logs: `/ecs/sourdough-ui`
- Verify security group rules
- Check task definition port mappings

### 502 Bad Gateway
- Container may not be healthy
- Check nginx is serving on port 80
- Verify health check endpoint works

### CORS Errors
- API needs CORS headers for UI domain
- Add to API: `sourdough.ui.dev.sprkzdoc.com`

## Testing After Deployment

```bash
# Health check
curl https://sourdough.ui.dev.sprkzdoc.com/health

# Load app in browser
open https://sourdough.ui.dev.sprkzdoc.com

# Check CloudWatch logs
aws logs tail /ecs/sourdough-ui --follow --region us-west-2
```

## Rollback

If deployment fails:

```bash
# List previous task definitions
aws ecs list-task-definitions --family-prefix sourdough-ui-task --region us-west-2

# Update to previous revision
aws ecs update-service \
  --cluster sprkzdoc-cluster-dev \
  --service sourdough-ui-service \
  --task-definition sourdough-ui-task:PREVIOUS_REVISION \
  --region us-west-2
```

## Version Management

Update version in:
1. `deploy.sh` (line 10): `VERSION="0.2.0"`
2. `package.json` (line 3): `"version": "0.2.0"`

## Cost Estimate

**Fargate pricing** (us-west-2):
- 256 CPU units: ~$0.04/hour
- 512 MB memory: ~$0.004/hour
- **Total**: ~$32/month (24/7 operation)

**Additional costs**:
- ALB: ~$16/month
- Data transfer: Variable
- CloudWatch Logs: Minimal

## Security Best Practices

1. **Use HTTPS only** - ALB handles SSL termination
2. **Security headers** - Already configured in nginx.conf
3. **No secrets in code** - API URL is public anyway
4. **Minimal IAM permissions** - Use least privilege
5. **Regular updates** - Keep base images updated

## Maintenance

### Update Dependencies
```bash
npm update
npm audit fix
```

### Update Base Images
Edit Dockerfile:
- `node:20-alpine` → `node:22-alpine`
- `nginx:alpine` → latest version

### Monitor Logs
```bash
aws logs tail /ecs/sourdough-ui --follow --region us-west-2
```

## Production Considerations

For production deployment:
1. Enable ALB access logs
2. Set up CloudWatch alarms
3. Configure auto-scaling
4. Use separate ECR repository
5. Implement CI/CD pipeline
6. Add monitoring (e.g., CloudWatch RUM)
7. Enable WAF on ALB
8. Use CDN (CloudFront) for static assets
