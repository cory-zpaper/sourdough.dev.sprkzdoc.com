# Sentry Setup Guide

This guide explains how to configure Sentry error tracking for the Sourdough API.

## Overview

Sentry is integrated into the application to track errors and exceptions across all API endpoints. The integration includes:

- Automatic error capturing in all PDF management endpoints
- Automatic error capturing in all metadata endpoints
- Tagged errors for easy filtering and organization
- Environment-based sampling rates (10% in production, 100% in development)
- Graceful degradation if Sentry is not configured

## Setup Instructions

### 1. Create a Sentry Project

1. Go to [sentry.io](https://sentry.io) and create an account (or log in)
2. Create a new project and select **Bun** as the platform
3. Copy your DSN (Data Source Name) - it looks like:
   ```
   https://[key]@[organization].ingest.sentry.io/[project-id]
   ```

### 2. Store DSN in AWS Systems Manager Parameter Store

The deployment uses AWS Systems Manager Parameter Store to securely store the Sentry DSN.

```bash
# Store the Sentry DSN in AWS Parameter Store
aws ssm put-parameter \
  --name "/sourdough/sentry-dsn" \
  --value "https://YOUR_KEY@YOUR_ORG.ingest.sentry.io/YOUR_PROJECT_ID" \
  --type "SecureString" \
  --region us-west-2
```

**Important:** Make sure your ECS task execution role (`ecsTaskExecutionRole`) has permission to read this parameter:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ssm:GetParameters",
        "ssm:GetParameter"
      ],
      "Resource": "arn:aws:ssm:us-west-2:347277718006:parameter/sourdough/*"
    }
  ]
}
```

### 3. Deploy the Application

Once the parameter is stored, deploy the application:

```bash
./deploy.sh
```

The deployment script will automatically configure Sentry using the DSN from Parameter Store.

## Configuration Details

### Environment Variables

The application uses these environment variables for Sentry:

- `SENTRY_DSN` - The Sentry Data Source Name (required for Sentry to work)
- `SENTRY_ENVIRONMENT` - The environment name (automatically set to `dev` or `production`)

### Trace Sampling

- **Production**: 10% of transactions are sampled (to reduce costs)
- **Development**: 100% of transactions are sampled (for debugging)

### Error Tracking Coverage

Sentry is integrated into these operations:

1. **PDF Store Initialization** (`initializePDFStore`)
   - Tags: `operation: initializePDFStore`
   - Level: `warning` (non-critical)

2. **Upload PDF** (`POST /api/pdfs`)
   - Tags: `operation: uploadPDF`, `endpoint: /api/pdfs`
   - Level: `error`

3. **Get PDF Details** (`GET /api/pdfs/:id`)
   - Tags: `operation: getPDFDetails`, `endpoint: /api/pdfs/:id`
   - Extra: `pdfId`
   - Level: `error`

4. **Delete PDF** (`DELETE /api/pdfs/:id`)
   - Tags: `operation: deletePDF`, `endpoint: /api/pdfs/:id`
   - Extra: `pdfId`
   - Level: `error`

5. **Save Metadata** (`POST /api/pdfs/:id/metadata`)
   - Tags: `operation: saveMetadata`, `endpoint: /api/pdfs/:id/metadata`
   - Extra: `pdfId`
   - Level: `error`

6. **Get Metadata** (`GET /api/pdfs/:id/metadata`)
   - Tags: `operation: getMetadata`, `endpoint: /api/pdfs/:id/metadata`
   - Extra: `pdfId`
   - Level: `error`

7. **Delete Metadata** (`DELETE /api/pdfs/:id/metadata`)
   - Tags: `operation: deleteMetadata`, `endpoint: /api/pdfs/:id/metadata`
   - Extra: `pdfId`
   - Level: `error`

8. **List Metadata** (`GET /api/metadata`)
   - Tags: `operation: listMetadata`, `endpoint: /api/metadata`
   - Level: `error`

## Testing

### Local Development

For local testing without Sentry:
```bash
bun run dev
```

You'll see: `⚠️  Sentry DSN not configured - error tracking disabled`

For local testing with Sentry:
```bash
SENTRY_DSN="your-dsn-here" bun run dev
```

You'll see: `✅ Sentry initialized (environment: development)`

### Verify Sentry is Working

1. Check CloudWatch logs after deployment for the initialization message:
   ```
   ✅ Sentry initialized (environment: dev)
   ```

2. Trigger a test error and check your Sentry dashboard:
   - Upload an invalid file
   - Try to access a non-existent PDF
   - Check for errors in the Sentry Issues tab

## Disabling Sentry

If you want to disable Sentry:

1. Remove the parameter from AWS Systems Manager:
   ```bash
   aws ssm delete-parameter --name "/sourdough/sentry-dsn" --region us-west-2
   ```

2. Remove the `secrets` section from `deploy.sh` (lines 124-129)

3. Redeploy the application

The application will run normally without Sentry, logging errors only to CloudWatch.

## Cost Considerations

Sentry offers a free tier with:
- 5,000 errors per month
- 10,000 performance units per month

The 10% trace sampling rate in production helps stay within free tier limits. Adjust `tracesSampleRate` in `index.ts` if needed.
