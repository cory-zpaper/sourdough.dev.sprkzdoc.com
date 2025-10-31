# New APIs Added: Journeys and WebHooks

This document describes the two new API resource types added to the Sourdough API.

## 1. Journey Instances API

Journey instances represent actual journey executions based on JourneyTemplates.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/journey-instances` | Create a new journey instance |
| GET | `/api/journey-instances` | List all journey instances |
| GET | `/api/journey-instances/:id` | Get a specific journey instance |
| PUT | `/api/journey-instances/:id` | Replace a journey instance (full update) |
| PATCH | `/api/journey-instances/:id` | Partially update a journey instance |
| DELETE | `/api/journey-instances/:id` | Delete a journey instance |

### Data Model

```typescript
interface Journey {
  id: string;                    // Auto-generated: journey_inst_{uuid}
  name?: string;
  description?: string;
  channels?: Array<{
    roleId?: string;
    channelTemplateId?: string;
  }>;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;            // ISO 8601 timestamp
  updatedAt: string;            // ISO 8601 timestamp
}
```

### Example Request (Create)

```bash
curl -X POST https://sourdough.dev.sprkzdoc.com/api/journey-instances \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Patient Onboarding Journey",
    "description": "Complete patient onboarding workflow",
    "channels": [
      {
        "roleId": "doctor",
        "channelTemplateId": "channel_abc123"
      }
    ]
  }'
```

### Example Response

```json
{
  "id": "journey_inst_d4e5f6g7-h8i9-j0k1-l2m3-n4o5p6q7r8s9",
  "name": "Patient Onboarding Journey",
  "description": "Complete patient onboarding workflow",
  "channels": [
    {
      "roleId": "doctor",
      "channelTemplateId": "channel_abc123"
    }
  ],
  "createdAt": "2025-10-28T14:30:00.000Z",
  "updatedAt": "2025-10-28T14:30:00.000Z"
}
```

### DynamoDB Table

- **Table Name**: `sourdough-journeys-dev`
- **Primary Key**: `id` (String)
- **Billing Mode**: PAY_PER_REQUEST
- **Region**: us-west-2

## 2. WebHooks API

WebHooks allow external systems to be notified of events or actions via HTTP callbacks.

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/webhooks` | Create a new webhook |
| GET | `/api/webhooks` | List all webhooks |
| GET | `/api/webhooks/:id` | Get a specific webhook |
| PUT | `/api/webhooks/:id` | Replace a webhook (full update) |
| PATCH | `/api/webhooks/:id` | Partially update a webhook |
| DELETE | `/api/webhooks/:id` | Delete a webhook |

### Data Model

```typescript
interface WebHook {
  id: string;                               // Auto-generated: webhook_{uuid}
  name: string;                             // Required
  description?: string;
  url: string;                              // Required: HTTP/HTTPS endpoint
  method: "GET" | "POST" | "PUT" | "PATCH"; // Required
  timeout?: number;                         // Milliseconds (default: 30000)
  authentication?: {
    type: "none" | "bearer" | "basic" | "apiKey";
    token?: string;                         // For bearer auth
    username?: string;                      // For basic auth
    password?: string;                      // For basic auth
    apiKeyHeader?: string;                  // For API key auth
    apiKeyValue?: string;                   // For API key auth
  };
  defaultPayload?: {
    includeJourneyData?: boolean;
    includeFormData?: boolean;
    customFields?: Record<string, any>;
    attachments?: {
      includeCurrentPDF?: boolean;
      includeAuditDocument?: boolean;
    };
  };
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;                       // ISO 8601 timestamp
  updatedAt: string;                       // ISO 8601 timestamp
}
```

### Example Request (Create)

```bash
curl -X POST https://sourdough.dev.sprkzdoc.com/api/webhooks \
  -H "Content-Type: application/json" \
  -d '{
    "name": "EMR Patient Intake",
    "description": "Sends patient enrollment data to EMR system",
    "url": "https://emr.example.com/api/v1/patients/intake",
    "method": "POST",
    "timeout": 30000,
    "authentication": {
      "type": "bearer",
      "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
    },
    "defaultPayload": {
      "includeJourneyData": true,
      "includeFormData": true,
      "customFields": {
        "source": "JourneyMan",
        "environment": "production"
      },
      "attachments": {
        "includeCurrentPDF": true,
        "includeAuditDocument": false
      }
    }
  }'
```

### Example Response

```json
{
  "id": "webhook_a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6",
  "name": "EMR Patient Intake",
  "description": "Sends patient enrollment data to EMR system",
  "url": "https://emr.example.com/api/v1/patients/intake",
  "method": "POST",
  "timeout": 30000,
  "authentication": {
    "type": "bearer",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  },
  "defaultPayload": {
    "includeJourneyData": true,
    "includeFormData": true,
    "customFields": {
      "source": "JourneyMan",
      "environment": "production"
    },
    "attachments": {
      "includeCurrentPDF": true,
      "includeAuditDocument": false
    }
  },
  "createdAt": "2025-10-28T14:30:00.000Z",
  "updatedAt": "2025-10-28T14:30:00.000Z"
}
```

### Minimal Example (Required Fields Only)

```bash
curl -X POST https://sourdough.dev.sprkzdoc.com/api/webhooks \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Simple Webhook",
    "url": "https://api.example.com/notify",
    "method": "POST"
  }'
```

### DynamoDB Table

- **Table Name**: `sourdough-webhooks-dev`
- **Primary Key**: `id` (String)
- **Billing Mode**: PAY_PER_REQUEST
- **Region**: us-west-2

## Authentication Types

### Bearer Token
```json
{
  "authentication": {
    "type": "bearer",
    "token": "your-bearer-token-here"
  }
}
```

### Basic Auth
```json
{
  "authentication": {
    "type": "basic",
    "username": "admin",
    "password": "secret"
  }
}
```

### API Key
```json
{
  "authentication": {
    "type": "apiKey",
    "apiKeyHeader": "X-API-Key",
    "apiKeyValue": "your-api-key-here"
  }
}
```

### No Authentication
```json
{
  "authentication": {
    "type": "none"
  }
}
```

## IAM Permissions

Both tables have been added to the `sourdough-task-role` IAM policy with full CRUD permissions:

```json
{
  "Effect": "Allow",
  "Action": [
    "dynamodb:PutItem",
    "dynamodb:GetItem",
    "dynamodb:UpdateItem",
    "dynamodb:DeleteItem",
    "dynamodb:Scan",
    "dynamodb:Query"
  ],
  "Resource": [
    "arn:aws:dynamodb:us-west-2:347277718006:table/sourdough-journeys-dev",
    "arn:aws:dynamodb:us-west-2:347277718006:table/sourdough-webhooks-dev"
  ]
}
```

## OpenAPI Documentation

Both APIs are documented in the OpenAPI specification:
- **Journeys**: Tag "Journeys" - "Journey instance management"
- **WebHooks**: Tag "WebHooks" - "WebHook configuration and management"

View the interactive documentation at: https://sourdough.dev.sprkzdoc.com/openapi

## Testing

Use the comprehensive test script to verify all CRUD operations:

```bash
./test-api.sh
```

The test script will:
1. Create journey instances and webhooks
2. List all resources
3. Retrieve specific resources by ID
4. Update resources (PATCH)
5. Delete resources
6. Clean up test data
