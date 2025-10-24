#!/bin/bash
set -e

# =============================================================================
# CONFIGURATION - UPDATE THESE VALUES FOR YOUR PROJECT
# =============================================================================

# Project Configuration
PROJECT_NAME="sourdough"
VERSION="0.1.0"
ENVIRONMENT="dev"
AWS_REGION="us-west-2"
AWS_ACCOUNT_ID="347277718006"

# Domain Configuration
SERVICE_DOMAIN="sourdough.dev.sprkzdoc.com"

# ECS Configuration
CLUSTER_NAME="sprkzdoc-cluster-dev"
SERVICE_NAME="sourdough-service"
TASK_FAMILY="sourdough-task"

# ECR Configuration
ECR_REPO="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${PROJECT_NAME}"

# IAM Roles (must exist in your AWS account)
TASK_EXECUTION_ROLE="arn:aws:iam::347277718006:role/ecsTaskExecutionRole"
TASK_ROLE="arn:aws:iam::347277718006:role/sourdough-task-role"

# CloudWatch Logs
LOG_GROUP="/ecs/${PROJECT_NAME}"

# Sentry Configuration (optional - leave empty to disable)
# Get your DSN from: https://sentry.io/settings/[your-org]/projects/[your-project]/keys/
SENTRY_DSN="${SENTRY_DSN:-}"  # Can be set via environment variable

# =============================================================================
# DEPLOYMENT SCRIPT - NO CHANGES NEEDED BELOW THIS LINE
# =============================================================================

echo "=========================================="
echo "Deploying ${PROJECT_NAME} v${VERSION}"
echo "=========================================="
echo ""

# Login to ECR
echo "🔑 Logging in to ECR..."
aws ecr get-login-password --region $AWS_REGION | sudo docker login --username AWS --password-stdin $ECR_REPO

# Build Docker image
echo "🏗️  Building Docker image..."
START_BUILD=$(date +%s)
sudo docker build -t ${PROJECT_NAME}:${VERSION} .
END_BUILD=$(date +%s)
BUILD_TIME=$((END_BUILD - START_BUILD))
echo "Build: ${BUILD_TIME}s"

# Tag image
echo "🏷️  Tagging image..."
sudo docker tag ${PROJECT_NAME}:${VERSION} ${ECR_REPO}:v${VERSION}
sudo docker tag ${PROJECT_NAME}:${VERSION} ${ECR_REPO}:latest

# Push to ECR
echo "⬆️  Pushing to ECR..."
START_PUSH=$(date +%s)
sudo docker push ${ECR_REPO}:v${VERSION}
sudo docker push ${ECR_REPO}:latest
END_PUSH=$(date +%s)
PUSH_TIME=$((END_PUSH - START_PUSH))
echo "Push: ${PUSH_TIME}s"

# Register task definition
echo "📝 Registering ECS task definition..."
TASK_DEF=$(cat <<EOFTASK
{
  "family": "${TASK_FAMILY}",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "${TASK_EXECUTION_ROLE}",
  "taskRoleArn": "${TASK_ROLE}",
  "containerDefinitions": [
    {
      "name": "app",
      "image": "${ECR_REPO}:v${VERSION}",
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
          "value": "${VERSION}"
        },
        {
          "name": "AWS_REGION",
          "value": "${AWS_REGION}"
        },
        {
          "name": "S3_BUCKET_NAME",
          "value": "sourdough-pdfs-${ENVIRONMENT}"
        },
        {
          "name": "DYNAMODB_TABLE_NAME",
          "value": "pdf-metadata"
        },
        {
          "name": "SENTRY_ENVIRONMENT",
          "value": "${ENVIRONMENT}"
        }
      ],
      "secrets": [
        {
          "name": "SENTRY_DSN",
          "valueFrom": "arn:aws:ssm:${AWS_REGION}:${AWS_ACCOUNT_ID}:parameter/sourdough/sentry-dsn"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "${LOG_GROUP}",
          "awslogs-region": "${AWS_REGION}",
          "awslogs-stream-prefix": "api"
        }
      }
    }
  ]
}
EOFTASK
)

REVISION=$(aws ecs register-task-definition \
  --cli-input-json "$TASK_DEF" \
  --region $AWS_REGION \
  --query 'taskDefinition.revision' \
  --output text)

echo "Registered revision ${REVISION}"

# Update ECS service
echo "🔄 Updating ECS service..."
aws ecs update-service \
  --cluster $CLUSTER_NAME \
  --service $SERVICE_NAME \
  --task-definition $TASK_FAMILY \
  --force-new-deployment \
  --region $AWS_REGION > /dev/null

# Wait for deployment
echo "⏳ Waiting for deployment (90s)..."
sleep 90

# Test deployment
echo ""
echo "Testing deployment..."
echo ""

# Test health endpoint
echo "=== Health Check ==="
curl -s https://${SERVICE_DOMAIN}/health | jq || echo "Health check endpoint not yet available (DNS may still be propagating)"
echo ""

# Calculate total time
TOTAL_TIME=$((BUILD_TIME + PUSH_TIME + 90))
MINUTES=$((TOTAL_TIME / 60))
SECONDS=$((TOTAL_TIME % 60))

echo ""
echo "Total: ${TOTAL_TIME}s (${MINUTES}m ${SECONDS}s)"
echo ""
echo "✨ Deployment complete!"
echo ""
echo "🌐 Service URL: https://${SERVICE_DOMAIN}"
echo ""
echo "Test your endpoints:"
echo "  curl https://${SERVICE_DOMAIN}/health"
echo "  curl https://${SERVICE_DOMAIN}/api/hello?name=Bun"
echo "  open https://${SERVICE_DOMAIN}/openapi"
