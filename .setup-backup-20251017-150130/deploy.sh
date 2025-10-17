#!/bin/bash
set -e

# =============================================================================
# CONFIGURATION - UPDATE THESE VALUES FOR YOUR PROJECT
# =============================================================================

# Project Configuration
PROJECT_NAME="my-bun-api"              # Change to your project name
VERSION="1.0.0"                        # Update with each deployment
AWS_REGION="us-west-2"                 # Your AWS region
AWS_ACCOUNT_ID="123456789012"          # Your AWS account ID

# ECS Configuration
CLUSTER_NAME="my-cluster"              # Your ECS cluster name
SERVICE_NAME="my-api-service"          # Your ECS service name
TASK_FAMILY="my-api-task"              # Your task definition family name

# ECR Configuration
ECR_REPO="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${PROJECT_NAME}"

# IAM Roles (must exist in your AWS account)
TASK_EXECUTION_ROLE="arn:aws:iam::${AWS_ACCOUNT_ID}:role/ecsTaskExecutionRole"
TASK_ROLE="arn:aws:iam::${AWS_ACCOUNT_ID}:role/my-ecs-task-role"

# CloudWatch Logs
LOG_GROUP="/ecs/${PROJECT_NAME}"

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
TASK_DEF=$(cat <<EOF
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
EOF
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

# Get the ALB endpoint (you'll need to set this)
# Uncomment and update with your ALB DNS name
# ALB_ENDPOINT="my-alb-123456.us-west-2.elb.amazonaws.com"
# echo "=== Health Check ==="
# curl -s https://${ALB_ENDPOINT}/health | jq

# Calculate total time
TOTAL_TIME=$((BUILD_TIME + PUSH_TIME + 90))
MINUTES=$((TOTAL_TIME / 60))
SECONDS=$((TOTAL_TIME % 60))

echo ""
echo "Total: ${TOTAL_TIME}s (${MINUTES}m ${SECONDS}s)"
echo ""
echo "✨ Deployment complete!"
echo ""
echo "Next steps:"
echo "  1. Update ALB_ENDPOINT in this script with your load balancer DNS"
echo "  2. Test your endpoints:"
echo "     curl https://your-domain.com/health"
echo "     curl https://your-domain.com/api/hello?name=Bun"
