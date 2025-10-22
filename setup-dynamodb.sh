#!/bin/bash

# Script to create DynamoDB table for PDF metadata storage
# Usage: ./setup-dynamodb.sh [table-name] [aws-region]

TABLE_NAME=${1:-pdf-metadata}
AWS_REGION=${2:-us-east-1}

echo "Creating DynamoDB table: $TABLE_NAME in region: $AWS_REGION"

aws dynamodb create-table \
    --table-name "$TABLE_NAME" \
    --attribute-definitions \
        AttributeName=s3Key,AttributeType=S \
    --key-schema \
        AttributeName=s3Key,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region "$AWS_REGION" \
    --tags Key=Project,Value=Sourdough Key=Purpose,Value=PDFMetadata

if [ $? -eq 0 ]; then
    echo "✓ Table created successfully!"
    echo "Waiting for table to become active..."

    aws dynamodb wait table-exists \
        --table-name "$TABLE_NAME" \
        --region "$AWS_REGION"

    echo "✓ Table is now active and ready to use"
    echo ""
    echo "Table ARN:"
    aws dynamodb describe-table \
        --table-name "$TABLE_NAME" \
        --region "$AWS_REGION" \
        --query 'Table.TableArn' \
        --output text
else
    echo "✗ Failed to create table"
    exit 1
fi
