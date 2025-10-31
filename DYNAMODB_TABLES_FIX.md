# DynamoDB Tables Creation Fix

## Problem Identified

When users tried to POST a MessageTemplate and then GET /api/messages, the API threw a `ResourceNotFound` exception.

**Root Cause:** The DynamoDB tables for template management didn't exist in the us-west-2 region.

## Tables Created

Created four new DynamoDB tables in us-west-2:

1. **sourdough-message-templates-dev**
   - Primary Key: `id` (String)
   - Used for: Message template storage
   - Endpoints: `/api/messages/*`

2. **sourdough-channel-templates-dev**
   - Primary Key: `id` (String)
   - Used for: Communication channel definitions
   - Endpoints: `/api/channels/*`

3. **sourdough-journey-templates-dev**
   - Primary Key: `id` (String)
   - Used for: Journey pattern blueprints
   - Endpoints: `/api/journeys/*`

4. **sourdough-viewer-configs-dev**
   - Primary Key: `id` (String)
   - Used for: PDF viewer configurations
   - Endpoints: `/api/viewer-configs/*`

## Table Configuration

All tables were created with:
- **Billing Mode:** PAY_PER_REQUEST (on-demand pricing)
- **Region:** us-west-2
- **Key Schema:** Single partition key `id` (HASH)
- **Attribute Type:** String (S)

## Commands Used

```bash
# Message Templates
aws dynamodb create-table \
  --table-name sourdough-message-templates-dev \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region us-west-2

# Channel Templates
aws dynamodb create-table \
  --table-name sourdough-channel-templates-dev \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region us-west-2

# Journey Templates
aws dynamodb create-table \
  --table-name sourdough-journey-templates-dev \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region us-west-2

# Viewer Configs
aws dynamodb create-table \
  --table-name sourdough-viewer-configs-dev \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region us-west-2
```

## Verification

```bash
# List all tables
aws dynamodb list-tables --region us-west-2

# Check table status
aws dynamodb describe-table --table-name sourdough-message-templates-dev --region us-west-2 --query 'Table.TableStatus'
```

## IAM Permissions

The `sourdough-task-role` already has permissions for these tables via the `SourdoughDynamoDBAccess` policy, which includes:
- dynamodb:PutItem
- dynamodb:GetItem
- dynamodb:UpdateItem
- dynamodb:DeleteItem
- dynamodb:Scan
- dynamodb:Query

## What Now Works

Users can now:
- ✅ POST /api/messages - Create message templates
- ✅ GET /api/messages - List all message templates
- ✅ GET /api/messages/:id - Get specific message template
- ✅ PUT /api/messages/:id - Replace message template
- ✅ PATCH /api/messages/:id - Partially update message template
- ✅ DELETE /api/messages/:id - Delete message template

And similarly for:
- `/api/channels/*` - Channel template management
- `/api/journeys/*` - Journey template management
- `/api/viewer-configs/*` - Viewer configuration management

## Template Data Relationships

The templates have referential integrity checks:
- **ChannelTemplate** references **MessageTemplate** (via `messageTemplateId`)
- **JourneyTemplate** references **ChannelTemplate** (via `channelTemplateId`)

These relationships are validated in the API code before creation/update operations.

## Complete Table List (us-west-2)

1. fperx-terraform-locks-dev (pre-existing)
2. pdf-metadata (pre-existing)
3. sourdough-message-templates-dev (NEW)
4. sourdough-channel-templates-dev (NEW)
5. sourdough-journey-templates-dev (NEW)
6. sourdough-viewer-configs-dev (NEW)

## Status

All tables are **ACTIVE** and ready for use.
