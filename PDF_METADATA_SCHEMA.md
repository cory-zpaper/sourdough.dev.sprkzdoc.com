# PDF Metadata Schema Definition

**Date:** October 31, 2025
**Status:** Schema structure defined, field details to be finalized

## Overview

This document defines the structure of JSON metadata stored in the `pdf-metadata` DynamoDB table. The metadata is associated with PDF documents using their S3 key (PDF ID) as the identifier.

## Schema Structure

### TypeScript Interface

```typescript
interface PDFMetadataRecord {
  s3Key: string;           // Primary key - PDF ID
  metadata: {
    summary?: Record<string, any>;           // Generic object - shape TBD
    template?: Record<string, any>;          // Generic object - shape TBD
    stampz?: Record<string, any>;            // Generic object - shape TBD
    workflow?: Record<string, any>;          // Generic object - shape TBD
    erxStickers?: Record<string, any>;       // Generic object - shape TBD
    pdfInfo?: Record<string, any>;           // Generic object - shape TBD
    fieldAssignments?: Record<string, any>;  // Generic object - shape TBD
  };
  createdAt: string;       // ISO 8601 timestamp
  updatedAt: string;       // ISO 8601 timestamp
}
```

### Field Descriptions

All fields within the `metadata` object are **optional** and their detailed shapes will be finalized as requirements are defined.

| Field | Purpose | Status |
|-------|---------|--------|
| **summary** | Summary information about the PDF document | Shape TBD |
| **template** | Template-related data and configuration | Shape TBD |
| **stampz** | Stamp/annotation data applied to the PDF | Shape TBD |
| **workflow** | Workflow state and progression data | Shape TBD |
| **erxStickers** | Electronic prescription stickers and markers | Shape TBD |
| **pdfInfo** | PDF document information and properties | Shape TBD |
| **fieldAssignments** | Field mapping and assignment data | Shape TBD |

## Example Usage

### Complete Record Example

```json
{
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
      "author": "Dr. Smith",
      "createdDate": "2024-10-15"
    },
    "workflow": {
      "currentStep": "review",
      "assignedTo": "pharmacy_tech_001",
      "completionPercentage": 75
    },
    "erxStickers": {
      "hasWarnings": false,
      "requiresSignature": true
    },
    "stampz": {
      "stamps": [],
      "annotations": []
    },
    "fieldAssignments": {
      "patientName": "field_001",
      "medication": "field_002"
    }
  },
  "createdAt": "2024-10-15T10:30:00.000Z",
  "updatedAt": "2024-10-15T14:22:00.000Z"
}
```

### Minimal Record Example

```json
{
  "s3Key": "pdf_def456",
  "metadata": {
    "summary": {
      "documentType": "consent-form"
    }
  },
  "createdAt": "2024-10-16T09:15:00.000Z",
  "updatedAt": "2024-10-16T09:15:00.000Z"
}
```

## API Integration

### Create or Update Metadata

**POST** `/api/pdfs/:id/metadata`

```bash
curl -X POST https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata \
  -H "Content-Type: application/json" \
  -d '{
    "summary": {
      "documentType": "prescription",
      "pageCount": 1
    },
    "template": {
      "templateId": "template_xyz"
    },
    "pdfInfo": {
      "title": "Patient Prescription Form"
    }
  }'
```

### Get Metadata

**GET** `/api/pdfs/:id/metadata`

```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata
```

### Delete Metadata

**DELETE** `/api/pdfs/:id/metadata`

```bash
curl -X DELETE https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata
```

### List All Metadata

**GET** `/api/metadata`

```bash
curl https://sourdough.dev.sprkzdoc.com/api/metadata
```

## OpenAPI Documentation

The schema is fully documented in the OpenAPI specification with TypeBox validation:

- View interactive documentation at: `https://sourdough.dev.sprkzdoc.com/openapi`
- Look for the **"Metadata"** tag
- All fields are properly typed with descriptions

### TypeBox Schema Definition

```typescript
const DynamoDBPDFMetadataContentSchema = t.Object({
  summary: t.Optional(t.Any({ description: 'Summary object - shape to be finalized' })),
  template: t.Optional(t.Any({ description: 'Template object - shape to be finalized' })),
  stampz: t.Optional(t.Any({ description: 'Stampz object - shape to be finalized' })),
  workflow: t.Optional(t.Any({ description: 'Workflow object - shape to be finalized' })),
  erxStickers: t.Optional(t.Any({ description: 'ERx stickers object - shape to be finalized' })),
  pdfInfo: t.Optional(t.Any({ description: 'PDF info object - shape to be finalized' })),
  fieldAssignments: t.Optional(t.Any({ description: 'Field assignments object - shape to be finalized' })),
}, { description: 'PDF metadata content stored in DynamoDB' });

const DynamoDBPDFMetadataRecordSchema = t.Object({
  s3Key: t.String({ description: 'PDF ID (primary key)' }),
  metadata: DynamoDBPDFMetadataContentSchema,
  createdAt: t.String({ description: 'ISO 8601 timestamp when record was created' }),
  updatedAt: t.String({ description: 'ISO 8601 timestamp when record was last updated' }),
}, { description: 'Complete PDF metadata record from DynamoDB' });
```

## Validation Rules

- All fields in the `metadata` object are **optional**
- Each field accepts any valid JSON object structure
- Maximum item size: **400 KB** (DynamoDB limit)
- The API validates that the `metadata` field is a JSON object
- Individual field structures are not validated (flexible design)

## Implementation Details

### Files Modified

1. **`index.ts`** (lines 81-96)
   - Added `PDFMetadataRecord` TypeScript interface

2. **`index.ts`** (lines 227-243)
   - Added `DynamoDBPDFMetadataContentSchema` TypeBox schema
   - Added `DynamoDBPDFMetadataRecordSchema` TypeBox schema

3. **`index.ts`** (lines 1303-1366, 1362-1407, 1405-1463, 1458-1500)
   - Updated POST /api/pdfs/:id/metadata endpoint with schema
   - Updated GET /api/pdfs/:id/metadata endpoint with schema
   - Updated DELETE /api/pdfs/:id/metadata endpoint with schema
   - Updated GET /api/metadata endpoint with schema

4. **`METADATA_API.md`**
   - Updated all examples to reflect new schema structure
   - Added field descriptions and usage guidelines

### DynamoDB Table

- **Table Name:** `pdf-metadata`
- **Primary Key:** `s3Key` (String)
- **Billing Mode:** PAY_PER_REQUEST
- **Region:** us-west-2

## Future Development

As each field's structure is finalized, this document will be updated with:

1. Detailed TypeScript interfaces for each field
2. Specific validation rules and constraints
3. Field-level examples and use cases
4. Migration notes for existing data (if applicable)

### Planned Field Definitions

Track the progress of field schema definitions here:

- [ ] **summary** - Define structure for document summary
- [ ] **template** - Define template configuration structure
- [ ] **stampz** - Define stamp and annotation structure
- [ ] **workflow** - Define workflow state structure
- [ ] **erxStickers** - Define ERx sticker structure
- [ ] **pdfInfo** - Define PDF information structure
- [ ] **fieldAssignments** - Define field assignment structure

## Related Documentation

- **API Documentation:** [METADATA_API.md](./METADATA_API.md)
- **S3 Metadata (Different System):** [METADATA.md](./METADATA.md) - Note: This is for S3 object metadata (label, description) and tags (project, client), not DynamoDB metadata
- **Project Overview:** [CLAUDE.md](./CLAUDE.md)

## Testing

### Test Schema Compilation

```bash
bun run test-metadata-schema.ts
```

### Test API Endpoints

```bash
# Create metadata
curl -X POST http://localhost:3000/api/pdfs/test-pdf-1/metadata \
  -H "Content-Type: application/json" \
  -d '{
    "summary": { "documentType": "test" },
    "pdfInfo": { "title": "Test Document" }
  }'

# Get metadata
curl http://localhost:3000/api/pdfs/test-pdf-1/metadata

# Delete metadata
curl -X DELETE http://localhost:3000/api/pdfs/test-pdf-1/metadata
```

## Notes

- This schema is separate from the S3 metadata system (label, description, project, client)
- DynamoDB metadata is for detailed, structured data about PDF processing
- S3 metadata is for classification and organizational purposes
- Both systems can be used together for comprehensive PDF metadata management

---

**Last Updated:** October 31, 2025
**Version:** 1.0
**Author:** Claude Code
