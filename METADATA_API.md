# PDF Metadata API Documentation

## Overview

The Sourdough API now supports storing and managing JSON metadata for PDF documents using AWS DynamoDB. Metadata is associated with PDFs using their S3 key (PDF ID) as the identifier.

**New:** Individual metadata sections can now be updated independently using the [Metadata Section API](./METADATA_SECTION_API.md). This provides better performance and prevents race conditions when updating different sections concurrently.

## Prerequisites

### 1. Install Dependencies

```bash
npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb
```

### 2. Create DynamoDB Table

Run the provided setup script:

```bash
./setup-dynamodb.sh [table-name] [aws-region]
```

Example:
```bash
./setup-dynamodb.sh pdf-metadata us-west-2
```

Or create manually via AWS CLI:
```bash
aws dynamodb create-table \
    --table-name pdf-metadata \
    --attribute-definitions AttributeName=s3Key,AttributeType=S \
    --key-schema AttributeName=s3Key,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region us-west-2
```

### 3. Configure IAM Permissions

Attach the provided IAM policy to your ECS task role:

```bash
aws iam put-role-policy \
    --role-name sourdough-task-role \
    --policy-name DynamoDBMetadataAccess \
    --policy-document file://iam-policy-dynamodb.json
```

Required permissions:
- `dynamodb:PutItem`
- `dynamodb:GetItem`
- `dynamodb:UpdateItem`
- `dynamodb:DeleteItem`
- `dynamodb:Scan`
- `dynamodb:Query`

### 4. Environment Variables

Set the following environment variables:

```bash
# Local development (.env file)
AWS_REGION=us-west-2
DYNAMODB_TABLE_NAME=pdf-metadata
S3_BUCKET_NAME=sourdough-pdfs-dev
```

For production, these are configured in `deploy.sh` (line 90-114).

## API Endpoints

### 1. Create or Update Metadata

**POST** `/api/pdfs/:id/metadata`

Associates JSON metadata with a PDF document. Creates new metadata or updates existing metadata.

**Request:**
```bash
curl -X POST http://localhost:3000/api/pdfs/pdf_abc123/metadata \
  -H "Content-Type: application/json" \
  -d '{
    "summary": {
      "documentType": "prescription",
      "pageCount": 1,
      "status": "processed"
    },
    "template": {
      "templateId": "template_xyz",
      "version": "1.0"
    },
    "pdfInfo": {
      "title": "Patient Prescription Form",
      "author": "Dr. Smith"
    },
    "workflow": {
      "currentStep": "review",
      "assignedTo": "pharmacy_tech_001"
    }
  }'
```

**Response (201 Created or 200 OK):**
```json
{
  "message": "Metadata created successfully",
  "s3Key": "pdf_abc123",
  "metadata": {
    "summary": {
      "documentType": "prescription",
      "pageCount": 1,
      "status": "processed"
    },
    "template": {
      "templateId": "template_xyz",
      "version": "1.0"
    },
    "pdfInfo": {
      "title": "Patient Prescription Form",
      "author": "Dr. Smith"
    },
    "workflow": {
      "currentStep": "review",
      "assignedTo": "pharmacy_tech_001"
    }
  },
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

### 2. Get Metadata

**GET** `/api/pdfs/:id/metadata`

Retrieves the JSON metadata associated with a PDF document.

**Request:**
```bash
curl http://localhost:3000/api/pdfs/pdf_abc123/metadata
```

**Response (200 OK):**
```json
{
  "s3Key": "pdf_abc123",
  "metadata": {
    "summary": {
      "documentType": "prescription",
      "pageCount": 1
    },
    "template": {
      "templateId": "template_xyz",
      "version": "1.0"
    },
    "pdfInfo": {
      "title": "Patient Prescription Form",
      "author": "Dr. Smith"
    }
  },
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

**Response (404 Not Found):**
```json
{
  "error": "Metadata not found for this PDF"
}
```

### 3. Delete Metadata

**DELETE** `/api/pdfs/:id/metadata`

Removes the JSON metadata associated with a PDF document.

**Request:**
```bash
curl -X DELETE http://localhost:3000/api/pdfs/pdf_abc123/metadata
```

**Response (200 OK):**
```json
{
  "message": "Metadata deleted successfully",
  "s3Key": "pdf_abc123"
}
```

**Response (404 Not Found):**
```json
{
  "error": "Metadata not found for this PDF"
}
```

### 4. List All Metadata

**GET** `/api/metadata`

Retrieves all PDF metadata entries stored in DynamoDB.

**Request:**
```bash
curl http://localhost:3000/api/metadata
```

**Response (200 OK):**
```json
{
  "metadata": [
    {
      "s3Key": "pdf_abc123",
      "metadata": {
        "summary": {
          "documentType": "prescription"
        },
        "pdfInfo": {
          "title": "Patient Prescription Form"
        }
      },
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z"
    },
    {
      "s3Key": "pdf_def456",
      "metadata": {
        "summary": {
          "documentType": "consent-form"
        },
        "pdfInfo": {
          "title": "Patient Consent Form"
        }
      },
      "createdAt": "2024-01-16T09:15:00.000Z",
      "updatedAt": "2024-01-16T09:15:00.000Z"
    }
  ],
  "count": 2
}
```

## Data Schema

### DynamoDB Table Structure

**Table Name:** `pdf-metadata` (configurable via env var)

**Primary Key:**
- Partition Key: `s3Key` (String) - The S3 key/PDF ID

**Attributes:**
- `s3Key` (String) - PDF identifier (same as PDF ID)
- `metadata` (Map/Object) - JSON object containing custom metadata
- `createdAt` (String) - ISO 8601 timestamp when metadata was first created
- `updatedAt` (String) - ISO 8601 timestamp of last update

### Metadata Field Structure

The `metadata` field follows a defined structure with the following optional fields. Each field is a generic object whose detailed shape will be finalized later:

```json
{
  "summary": {},           // Object - shape to be finalized
  "template": {},          // Object - shape to be finalized
  "stampz": {},            // Object - shape to be finalized
  "workflow": {},          // Object - shape to be finalized
  "erxStickers": {},       // Object - shape to be finalized
  "pdfInfo": {},           // Object - shape to be finalized
  "fieldAssignments": {}   // Object - shape to be finalized
}
```

**Field Descriptions:**

- **summary**: Summary information about the PDF
- **template**: Template-related data and configuration
- **stampz**: Stamp/annotation data applied to the PDF
- **workflow**: Workflow state and progression data
- **erxStickers**: Electronic prescription stickers and markers
- **pdfInfo**: PDF document information and properties
- **fieldAssignments**: Field mapping and assignment data

**Example Record:**
```json
{
  "s3Key": "pdf_abc123",
  "metadata": {
    "summary": {
      "documentType": "prescription",
      "pageCount": 1
    },
    "template": {
      "templateId": "template_xyz",
      "version": "1.0"
    },
    "pdfInfo": {
      "title": "Patient Prescription",
      "author": "Dr. Smith"
    }
  },
  "createdAt": "2024-01-15T10:30:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

**Validation:**
- All fields in the `metadata` object are optional
- Each field can contain any valid JSON object
- Maximum item size: 400 KB (DynamoDB limit)
- The shapes of individual fields will be finalized and documented as they are defined

## Error Handling

All endpoints include comprehensive error handling:

- **400 Bad Request** - Invalid metadata format (not a JSON object)
- **404 Not Found** - Metadata not found for the given PDF ID
- **500 Internal Server Error** - DynamoDB operation failed

Error responses follow this format:
```json
{
  "error": "Error message description"
}
```

## Testing

### Local Development Testing

1. Ensure AWS credentials are configured:
```bash
aws configure
# or use AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY env vars
```

2. Start the development server:
```bash
bun run dev
```

3. Test the endpoints using curl:

```bash
# Create metadata
curl -X POST http://localhost:3000/api/pdfs/test-pdf-1/metadata \
  -H "Content-Type: application/json" \
  -d '{"title": "Test Document", "author": "Test User"}'

# Get metadata
curl http://localhost:3000/api/pdfs/test-pdf-1/metadata

# List all metadata
curl http://localhost:3000/api/metadata

# Delete metadata
curl -X DELETE http://localhost:3000/api/pdfs/test-pdf-1/metadata
```

### Integration with PDF Endpoints

Typical workflow:

1. Upload PDF: `POST /api/pdfs`
2. Store metadata: `POST /api/pdfs/{id}/metadata`
3. Retrieve PDF with metadata:
   - Get PDF details: `GET /api/pdfs/{id}`
   - Get metadata: `GET /api/pdfs/{id}/metadata`
4. Delete both:
   - Delete PDF: `DELETE /api/pdfs/{id}`
   - Delete metadata: `DELETE /api/pdfs/{id}/metadata`

**Note:** PDF and metadata operations are independent. Deleting a PDF does not automatically delete its metadata and vice versa.

## Deployment

The metadata API is automatically deployed with the main application:

```bash
./deploy.sh
```

The deployment script includes the `DYNAMODB_TABLE_NAME` environment variable in the ECS task definition.

## OpenAPI Documentation

All metadata endpoints are documented in the OpenAPI specification. View the interactive documentation at:

```
http://localhost:3000/openapi
```

Look for the "Metadata" tag in the API documentation.

## Cost Considerations

DynamoDB pricing with PAY_PER_REQUEST billing:

- **Write requests:** $1.25 per million write request units
- **Read requests:** $0.25 per million read request units
- **Storage:** $0.25 per GB-month

Example: For 100,000 metadata operations/month with 1 MB total storage:
- Cost: ~$0.50/month

This is significantly cheaper than RDS for low-to-moderate traffic.

## Architecture Decisions

### Why DynamoDB?

1. **Serverless** - No database servers to manage
2. **Simple Access Pattern** - Key-value lookups by S3 key
3. **Auto-scaling** - Handles traffic spikes automatically
4. **Low Latency** - Single-digit millisecond response times
5. **Cost-effective** - Pay only for what you use
6. **No Connection Management** - Direct API calls via AWS SDK

### Schema Flexibility

The metadata field is intentionally unstructured to support:
- Different document types with varying metadata needs
- Easy adaptation to changing requirements
- No database migrations required for metadata changes

If you need strict validation, add schema validation in the endpoint handler using a library like Zod or JSON Schema.

## Troubleshooting

### Common Issues

**1. "Failed to save metadata to DynamoDB"**
- Verify table exists: `aws dynamodb describe-table --table-name pdf-metadata`
- Check IAM permissions on ECS task role
- Verify AWS credentials are configured locally

**2. "Metadata not found for this PDF"**
- Metadata must be created separately from PDF upload
- Use the exact PDF ID returned from the upload endpoint
- Check if metadata exists: `GET /api/metadata`

**3. "Invalid metadata. Must be a JSON object"**
- Ensure Content-Type header is `application/json`
- Verify request body is valid JSON
- Metadata must be an object, not a string or array

**4. DynamoDB table not accessible from ECS**
- Verify security groups allow outbound HTTPS (port 443)
- Check VPC endpoints if using private subnets
- Confirm task role has DynamoDB permissions

## Future Enhancements

Consider adding:
- Schema validation using Zod
- Full-text search using DynamoDB + OpenSearch
- Automatic metadata extraction from PDF content
- Cascade delete (delete metadata when PDF is deleted)
- Pagination for list endpoint (currently uses Scan)
- Query by metadata fields using Global Secondary Indexes
