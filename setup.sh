#!/bin/bash

# =============================================================================
# Bun + Elysia API Starter - Interactive Setup Script
# =============================================================================
# This script helps you customize the starter template for your new project
# It will update: package.json, index.ts, deploy.sh, and README.md
# =============================================================================

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Print functions
print_header() {
    echo ""
    echo -e "${BLUE}${BOLD}========================================${NC}"
    echo -e "${BLUE}${BOLD}$1${NC}"
    echo -e "${BLUE}${BOLD}========================================${NC}"
    echo ""
}

print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

# Ask a question with a default value
ask() {
    local prompt="$1"
    local default="$2"
    local result

    if [ -n "$default" ]; then
        echo -e "${BOLD}${prompt}${NC} ${YELLOW}(default: ${default})${NC}" >&2
    else
        echo -e "${BOLD}${prompt}${NC}" >&2
    fi

    read -r result

    if [ -z "$result" ] && [ -n "$default" ]; then
        result="$default"
    fi

    echo "$result"
}

# Confirm action
confirm() {
    local prompt="$1"
    local response

    echo -e "${YELLOW}${BOLD}${prompt} (y/n):${NC} " >&2
    read -r response

    case "$response" in
        [yY][eE][sS]|[yY])
            return 0
            ;;
        *)
            return 1
            ;;
    esac
}

# =============================================================================
# Load Default Values from Configuration File
# =============================================================================

# Hardcoded fallback defaults
FALLBACK_PROJECT_NAME="my-bun-api"
FALLBACK_PROJECT_DESCRIPTION="A Bun + Elysia REST API"
FALLBACK_PROJECT_VERSION="1.0.0"
FALLBACK_AWS_ACCOUNT_ID="347277718006"
FALLBACK_AWS_REGION="us-west-2"

# Try to load from .setup-defaults file
if [ -f ".setup-defaults" ]; then
    source .setup-defaults
    print_info "Loaded defaults from .setup-defaults"
else
    print_info "Using built-in defaults (.setup-defaults not found)"
fi

# Set defaults (use file values if available, otherwise fallbacks)
DEFAULT_PROJECT_NAME="${DEFAULT_PROJECT_NAME:-$FALLBACK_PROJECT_NAME}"
DEFAULT_PROJECT_DESCRIPTION="${DEFAULT_PROJECT_DESCRIPTION:-$FALLBACK_PROJECT_DESCRIPTION}"
DEFAULT_PROJECT_VERSION="${DEFAULT_PROJECT_VERSION:-$FALLBACK_PROJECT_VERSION}"
DEFAULT_API_TITLE="${DEFAULT_API_TITLE}"  # Empty is ok, will use project name
DEFAULT_AWS_ACCOUNT_ID="${DEFAULT_AWS_ACCOUNT_ID:-$FALLBACK_AWS_ACCOUNT_ID}"
DEFAULT_AWS_REGION="${DEFAULT_AWS_REGION:-$FALLBACK_AWS_REGION}"
DEFAULT_ENVIRONMENT="${DEFAULT_ENVIRONMENT:-dev}"  # Default to dev
DEFAULT_BASE_DOMAIN="${DEFAULT_BASE_DOMAIN}"  # Empty is ok
DEFAULT_SUBDOMAIN="${DEFAULT_SUBDOMAIN}"  # Empty is ok, will use project name
DEFAULT_CLUSTER_NAME="${DEFAULT_CLUSTER_NAME}"  # Empty is ok, will use pattern
DEFAULT_SERVICE_NAME="${DEFAULT_SERVICE_NAME}"  # Empty is ok, will use pattern
DEFAULT_TASK_FAMILY="${DEFAULT_TASK_FAMILY}"  # Empty is ok, will use pattern
DEFAULT_TASK_EXECUTION_ROLE="${DEFAULT_TASK_EXECUTION_ROLE}"  # Empty is ok, will use pattern
DEFAULT_TASK_ROLE="${DEFAULT_TASK_ROLE}"  # Empty is ok, will use pattern

# =============================================================================
# Main setup
# =============================================================================

clear
print_header "🚀 Bun + Elysia API Starter Setup"

echo "This wizard will help you customize the starter template for your new project."
echo "You can press Enter to accept defaults shown in yellow."
echo ""

if ! confirm "Ready to begin setup?"; then
    echo "Setup cancelled."
    exit 0
fi

# =============================================================================
# Gather Project Information
# =============================================================================

print_header "📋 Project Information"

PROJECT_NAME=$(ask "What is your project name? (lowercase, hyphens allowed)" "$DEFAULT_PROJECT_NAME")
PROJECT_DESCRIPTION=$(ask "Brief description of your project" "$DEFAULT_PROJECT_DESCRIPTION")
PROJECT_VERSION=$(ask "Initial version" "$DEFAULT_PROJECT_VERSION")

# Use DEFAULT_API_TITLE if set, otherwise use PROJECT_NAME
if [ -n "$DEFAULT_API_TITLE" ]; then
    API_TITLE=$(ask "API title (for OpenAPI docs)" "$DEFAULT_API_TITLE")
else
    API_TITLE=$(ask "API title (for OpenAPI docs)" "$PROJECT_NAME")
fi

# Convert project name to different formats
PROJECT_NAME_UPPER=$(echo "$PROJECT_NAME" | tr '[:lower:]' '[:upper:]' | tr '-' '_')
PROJECT_NAME_CAMEL=$(echo "$PROJECT_NAME" | sed -r 's/(^|-)([a-z])/\U\2/g' | sed 's/-//g')

# =============================================================================
# AWS Configuration (Optional)
# =============================================================================

print_header "☁️  AWS Configuration (Optional)"
echo "If you plan to deploy to AWS ECS, provide these details now."
echo "You can skip this and configure deploy.sh manually later."
echo ""

CONFIGURE_AWS=false
if confirm "Configure AWS deployment settings now?"; then
    CONFIGURE_AWS=true

    AWS_ACCOUNT_ID=$(ask "AWS Account ID" "$DEFAULT_AWS_ACCOUNT_ID")
    AWS_REGION=$(ask "AWS Region" "$DEFAULT_AWS_REGION")

    # Environment configuration
    ENVIRONMENT=$(ask "Environment (dev/staging/prod)" "$DEFAULT_ENVIRONMENT")

    # DNS/Route53 configuration
    echo ""
    if [ -n "$DEFAULT_BASE_DOMAIN" ]; then
        BASE_DOMAIN=$(ask "Base domain (e.g., sprkzdoc.com)" "$DEFAULT_BASE_DOMAIN")
    else
        BASE_DOMAIN=$(ask "Base domain (leave empty to skip DNS config)" "")
    fi

    if [ -n "$BASE_DOMAIN" ]; then
        # Slugify project name for subdomain (remove special chars, lowercase)
        SLUGIFIED_NAME=$(echo "$PROJECT_NAME" | tr '[:upper:]' '[:lower:]' | sed 's/[^a-z0-9-]/-/g' | sed 's/--*/-/g' | sed 's/^-//' | sed 's/-$//')

        if [ -n "$DEFAULT_SUBDOMAIN" ]; then
            SUBDOMAIN=$(ask "Service subdomain" "$DEFAULT_SUBDOMAIN")
        else
            SUBDOMAIN=$(ask "Service subdomain" "$SLUGIFIED_NAME")
        fi

        # Construct full domain
        SERVICE_DOMAIN="${SUBDOMAIN}.${ENVIRONMENT}.${BASE_DOMAIN}"

        print_success "Service will be available at: https://${SERVICE_DOMAIN}"
    else
        SERVICE_DOMAIN=""
    fi
    echo ""

    # Use DEFAULT values if set, otherwise use project-based patterns
    if [ -n "$DEFAULT_CLUSTER_NAME" ]; then
        CLUSTER_NAME=$(ask "ECS Cluster Name" "$DEFAULT_CLUSTER_NAME")
    else
        CLUSTER_NAME=$(ask "ECS Cluster Name" "${PROJECT_NAME}-cluster")
    fi

    if [ -n "$DEFAULT_SERVICE_NAME" ]; then
        SERVICE_NAME=$(ask "ECS Service Name" "$DEFAULT_SERVICE_NAME")
    else
        SERVICE_NAME=$(ask "ECS Service Name" "${PROJECT_NAME}-service")
    fi

    if [ -n "$DEFAULT_TASK_FAMILY" ]; then
        TASK_FAMILY=$(ask "ECS Task Family" "$DEFAULT_TASK_FAMILY")
    else
        TASK_FAMILY=$(ask "ECS Task Family" "${PROJECT_NAME}-task")
    fi

    if [ -n "$DEFAULT_TASK_EXECUTION_ROLE" ]; then
        TASK_EXECUTION_ROLE=$(ask "Task Execution Role ARN" "$DEFAULT_TASK_EXECUTION_ROLE")
    else
        TASK_EXECUTION_ROLE=$(ask "Task Execution Role ARN" "arn:aws:iam::${AWS_ACCOUNT_ID}:role/ecsTaskExecutionRole")
    fi

    if [ -n "$DEFAULT_TASK_ROLE" ]; then
        TASK_ROLE=$(ask "Task Role ARN" "$DEFAULT_TASK_ROLE")
    else
        TASK_ROLE=$(ask "Task Role ARN" "arn:aws:iam::${AWS_ACCOUNT_ID}:role/${PROJECT_NAME}-task-role")
    fi
fi

# =============================================================================
# Summary
# =============================================================================

print_header "📝 Configuration Summary"

echo "Project Name:        ${PROJECT_NAME}"
echo "Description:         ${PROJECT_DESCRIPTION}"
echo "Version:             ${PROJECT_VERSION}"
echo "API Title:           ${API_TITLE}"

if [ "$CONFIGURE_AWS" = true ]; then
    echo ""
    echo "AWS Account:         ${AWS_ACCOUNT_ID}"
    echo "AWS Region:          ${AWS_REGION}"
    echo "Environment:         ${ENVIRONMENT}"
    if [ -n "$SERVICE_DOMAIN" ]; then
        echo "Service URL:         https://${SERVICE_DOMAIN}"
    fi
    echo "ECS Cluster:         ${CLUSTER_NAME}"
    echo "ECS Service:         ${SERVICE_NAME}"
fi

echo ""

if ! confirm "Proceed with these settings?"; then
    echo "Setup cancelled. No files were modified."
    exit 0
fi

# =============================================================================
# Backup Original Files
# =============================================================================

print_header "💾 Creating Backups"

BACKUP_DIR=".setup-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP_DIR"

for file in package.json index.ts deploy.sh README.md; do
    if [ -f "$file" ]; then
        cp "$file" "$BACKUP_DIR/"
        print_success "Backed up $file"
    fi
done

print_info "Backups saved to: ${BACKUP_DIR}"

# =============================================================================
# Update Files
# =============================================================================

print_header "🔧 Updating Files"

# 1. Update package.json
print_info "Updating package.json..."
cat > package.json <<EOF
{
  "name": "${PROJECT_NAME}",
  "version": "${PROJECT_VERSION}",
  "description": "${PROJECT_DESCRIPTION}",
  "type": "module",
  "scripts": {
    "dev": "bun run --watch index.ts",
    "start": "bun run index.ts"
  },
  "dependencies": {
    "elysia": "^1.1.23",
    "@elysiajs/openapi": "^1.1.4"
  },
  "devDependencies": {
    "bun-types": "^1.3.0"
  }
}
EOF
print_success "Updated package.json"

# 2. Update index.ts
print_info "Updating index.ts..."
cat > index.ts <<'EOFTS'
import { Elysia } from "elysia";
import { openapi } from "@elysiajs/openapi";

const VERSION = process.env.VERSION || "VERSION_PLACEHOLDER";
const PORT = parseInt(process.env.PORT || "3000");

const app = new Elysia()
  .use(openapi({
    documentation: {
      info: {
        title: "API_TITLE_PLACEHOLDER",
        version: VERSION,
        description: "API_DESCRIPTION_PLACEHOLDER"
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
    <title>API_TITLE_PLACEHOLDER</title>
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
        <h1>🚀 API_TITLE_PLACEHOLDER <span class="version">v${VERSION}</span></h1>
        <p>API_DESCRIPTION_PLACEHOLDER</p>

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
EOFTS

# Replace placeholders in index.ts
sed -i "s/VERSION_PLACEHOLDER/${PROJECT_VERSION}/g" index.ts
sed -i "s/API_TITLE_PLACEHOLDER/${API_TITLE}/g" index.ts
sed -i "s/API_DESCRIPTION_PLACEHOLDER/${PROJECT_DESCRIPTION}/g" index.ts

print_success "Updated index.ts"

# 3. Update deploy.sh
print_info "Updating deploy.sh..."

if [ "$CONFIGURE_AWS" = true ]; then
    cat > deploy.sh <<EOF
#!/bin/bash
set -e

# =============================================================================
# CONFIGURATION - UPDATE THESE VALUES FOR YOUR PROJECT
# =============================================================================

# Project Configuration
PROJECT_NAME="${PROJECT_NAME}"
VERSION="${PROJECT_VERSION}"
ENVIRONMENT="${ENVIRONMENT}"
AWS_REGION="${AWS_REGION}"
AWS_ACCOUNT_ID="${AWS_ACCOUNT_ID}"

# Domain Configuration$(if [ -n "$SERVICE_DOMAIN" ]; then echo "
SERVICE_DOMAIN=\"${SERVICE_DOMAIN}\""; fi)

# ECS Configuration
CLUSTER_NAME="${CLUSTER_NAME}"
SERVICE_NAME="${SERVICE_NAME}"
TASK_FAMILY="${TASK_FAMILY}"

# ECR Configuration
ECR_REPO="\${AWS_ACCOUNT_ID}.dkr.ecr.\${AWS_REGION}.amazonaws.com/\${PROJECT_NAME}"

# IAM Roles (must exist in your AWS account)
TASK_EXECUTION_ROLE="${TASK_EXECUTION_ROLE}"
TASK_ROLE="${TASK_ROLE}"

# CloudWatch Logs
LOG_GROUP="/ecs/\${PROJECT_NAME}"

# =============================================================================
# DEPLOYMENT SCRIPT - NO CHANGES NEEDED BELOW THIS LINE
# =============================================================================

echo "=========================================="
echo "Deploying \${PROJECT_NAME} v\${VERSION}"
echo "=========================================="
echo ""

# Login to ECR
echo "🔑 Logging in to ECR..."
aws ecr get-login-password --region \$AWS_REGION | sudo docker login --username AWS --password-stdin \$ECR_REPO

# Build Docker image
echo "🏗️  Building Docker image..."
START_BUILD=\$(date +%s)
sudo docker build -t \${PROJECT_NAME}:\${VERSION} .
END_BUILD=\$(date +%s)
BUILD_TIME=\$((END_BUILD - START_BUILD))
echo "Build: \${BUILD_TIME}s"

# Tag image
echo "🏷️  Tagging image..."
sudo docker tag \${PROJECT_NAME}:\${VERSION} \${ECR_REPO}:v\${VERSION}
sudo docker tag \${PROJECT_NAME}:\${VERSION} \${ECR_REPO}:latest

# Push to ECR
echo "⬆️  Pushing to ECR..."
START_PUSH=\$(date +%s)
sudo docker push \${ECR_REPO}:v\${VERSION}
sudo docker push \${ECR_REPO}:latest
END_PUSH=\$(date +%s)
PUSH_TIME=\$((END_PUSH - START_PUSH))
echo "Push: \${PUSH_TIME}s"

# Register task definition
echo "📝 Registering ECS task definition..."
TASK_DEF=\$(cat <<EOFTASK
{
  "family": "\${TASK_FAMILY}",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "\${TASK_EXECUTION_ROLE}",
  "taskRoleArn": "\${TASK_ROLE}",
  "containerDefinitions": [
    {
      "name": "app",
      "image": "\${ECR_REPO}:v\${VERSION}",
      "essential": true,
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "PORT",
          "value": "3000"
        },
        {
          "name": "VERSION",
          "value": "\${VERSION}"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "\${LOG_GROUP}",
          "awslogs-region": "\${AWS_REGION}",
          "awslogs-stream-prefix": "api"
        }
      }
    }
  ]
}
EOFTASK
)

REVISION=\$(aws ecs register-task-definition \\
  --cli-input-json "\$TASK_DEF" \\
  --region \$AWS_REGION \\
  --query 'taskDefinition.revision' \\
  --output text)

echo "Registered revision \${REVISION}"

# Update ECS service
echo "🔄 Updating ECS service..."
aws ecs update-service \\
  --cluster \$CLUSTER_NAME \\
  --service \$SERVICE_NAME \\
  --task-definition \$TASK_FAMILY \\
  --force-new-deployment \\
  --region \$AWS_REGION > /dev/null

# Wait for deployment
echo "⏳ Waiting for deployment (90s)..."
sleep 90

# Test deployment
echo ""
echo "Testing deployment..."
echo ""

$(if [ -n "$SERVICE_DOMAIN" ]; then echo "# Test health endpoint
echo \"=== Health Check ===\"
curl -s https://\${SERVICE_DOMAIN}/health | jq || echo \"Health check endpoint not yet available (DNS may still be propagating)\"
echo \"\""; else echo "# Get the ALB endpoint (you'll need to set this)
# Uncomment and update with your domain or ALB DNS name
# SERVICE_DOMAIN=\"my-api.dev.example.com\"
# echo \"=== Health Check ===\"
# curl -s https://\${SERVICE_DOMAIN}/health | jq
# echo \"\""; fi)

# Calculate total time
TOTAL_TIME=\$((BUILD_TIME + PUSH_TIME + 90))
MINUTES=\$((TOTAL_TIME / 60))
SECONDS=\$((TOTAL_TIME % 60))

echo ""
echo "Total: \${TOTAL_TIME}s (\${MINUTES}m \${SECONDS}s)"
echo ""
echo "✨ Deployment complete!"
echo ""
$(if [ -n "$SERVICE_DOMAIN" ]; then echo "echo \"🌐 Service URL: https://\${SERVICE_DOMAIN}\"
echo \"\"
echo \"Test your endpoints:\"
echo \"  curl https://\${SERVICE_DOMAIN}/health\"
echo \"  curl https://\${SERVICE_DOMAIN}/api/hello?name=Bun\"
echo \"  open https://\${SERVICE_DOMAIN}/openapi\""; else echo "echo \"Next steps:\"
echo \"  1. Configure Route53 or update SERVICE_DOMAIN in this script\"
echo \"  2. Test your endpoints:\"
echo \"     curl https://your-domain.com/health\"
echo \"     curl https://your-domain.com/api/hello?name=Bun\""; fi)
EOF
else
    # Keep original template with project name updated
    sed -i "s/my-bun-api/${PROJECT_NAME}/g" deploy.sh
    sed -i "s/1.0.0/${PROJECT_VERSION}/g" deploy.sh
fi

chmod +x deploy.sh
print_success "Updated deploy.sh"

# 4. Update README.md
print_info "Updating README.md..."
cat > README.md <<EOF
# ${API_TITLE}

${PROJECT_DESCRIPTION}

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

\`\`\`bash
# Install dependencies
bun install
\`\`\`

### Development

\`\`\`bash
# Run with hot reload
bun run dev
\`\`\`

The API will be available at \`http://localhost:3000\`

### Production

\`\`\`bash
# Run in production mode
bun run start
\`\`\`

## Available Endpoints

- \`GET /\` - Landing page
- \`GET /health\` - Health check
- \`GET /openapi\` - Interactive API documentation (Scalar UI)
- \`GET /openapi/json\` - OpenAPI specification (JSON)
- \`GET /api/hello?name=World\` - Example GET endpoint
- \`POST /api/echo\` - Example POST endpoint

## Docker

### Build Image

\`\`\`bash
docker build -t ${PROJECT_NAME}:${PROJECT_VERSION} .
\`\`\`

### Run Container

\`\`\`bash
docker run -d -p 3000:3000 --name ${PROJECT_NAME} ${PROJECT_NAME}:${PROJECT_VERSION}
\`\`\`

### Test

\`\`\`bash
curl http://localhost:3000/health
\`\`\`

## Deployment

### AWS ECS Deployment

The project includes a deployment script for AWS ECS:

\`\`\`bash
./deploy.sh
\`\`\`

**Before first deployment:**
1. Update the configuration section in \`deploy.sh\` (lines 9-27)
2. Ensure AWS infrastructure is set up (ECS cluster, ECR repo, VPC, ALB, etc.)
3. Configure AWS CLI credentials

## Project Structure

\`\`\`
.
├── index.ts          # Main application file
├── package.json      # Dependencies and scripts
├── Dockerfile        # Docker configuration
├── deploy.sh         # AWS ECS deployment script
└── README.md         # This file
\`\`\`

## Adding New Endpoints

Add new routes in \`index.ts\` before the \`.listen()\` call:

\`\`\`typescript
.get("/api/myendpoint", ({ query }) => {
  return { message: "Hello!" };
}, {
  detail: {
    tags: ['MyTag'],
    summary: 'My endpoint',
    description: 'Description of what this does'
  }
})
\`\`\`

## Environment Variables

- \`PORT\` - Server port (default: 3000)
- \`VERSION\` - API version (default: ${PROJECT_VERSION})
- \`NODE_ENV\` - Environment (default: development)

## License

MIT
EOF

print_success "Updated README.md"

# =============================================================================
# Reinitialize bun.lockb
# =============================================================================

print_header "📦 Installing Dependencies"

if command -v bun &> /dev/null; then
    print_info "Running bun install..."
    rm -f bun.lockb
    bun install
    print_success "Dependencies installed"
else
    print_warning "Bun not found. Skipping dependency installation."
    print_info "Install Bun: curl -fsSL https://bun.sh/install | bash"
fi

# =============================================================================
# Git Reinitialization (Optional)
# =============================================================================

print_header "🔧 Git Configuration"

if [ -d ".git" ] && confirm "Reinitialize git repository for new project?"; then
    print_info "Removing old git history..."
    rm -rf .git

    print_info "Initializing new git repository..."
    git init
    git add .
    git commit -m "Initial commit: ${PROJECT_NAME} v${PROJECT_VERSION}"

    print_success "Git repository reinitialized"
    print_info "To add remote: git remote add origin <your-repo-url>"
fi

# =============================================================================
# Cleanup
# =============================================================================

print_header "🧹 Cleanup"

# Remove this setup script
if confirm "Remove this setup script? (recommended)"; then
    rm -f setup.sh
    print_success "Removed setup.sh"
else
    print_info "Kept setup.sh"
fi

# =============================================================================
# Summary
# =============================================================================

print_header "✨ Setup Complete!"

echo "Your project has been customized:"
echo ""
echo "  Name:        ${PROJECT_NAME}"
echo "  Version:     ${PROJECT_VERSION}"
echo "  Description: ${PROJECT_DESCRIPTION}"
echo ""
echo "Backups saved to: ${BACKUP_DIR}"
echo ""
echo "Next steps:"
echo ""
echo "  1. Start development:"
echo "     ${GREEN}bun run dev${NC}"
echo ""
echo "  2. View your API:"
echo "     ${BLUE}http://localhost:3000${NC}"
echo ""
echo "  3. Check OpenAPI docs:"
echo "     ${BLUE}http://localhost:3000/openapi${NC}"
echo ""

if [ "$CONFIGURE_AWS" = false ]; then
    echo "  4. Configure AWS deployment:"
    echo "     Edit deploy.sh lines 9-27 with your AWS settings"
    echo ""
fi

echo "Happy coding! 🚀"
echo ""
