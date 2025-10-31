# PDF Metadata and Tagging Implementation

## Overview

This document describes the implementation of S3 metadata and tagging support for PDF uploads in the Sourdough API. The implementation follows the strategy outlined in `METADATA.md` and provides a comprehensive system for storing, retrieving, and updating document metadata and tags.

## What Was Done

### 1. Data Model Updates

#### PDFMetadata Interface Enhancement (index.ts:64-76)

Added four new optional fields to the `PDFMetadata` interface:

```typescript
interface PDFMetadata {
  id: string;
  filename: string;
  size: number;
  uploadedAt: string;
  s3Key: string;
  // S3 User-Defined Metadata (stored with object)
  label?: string;        // Document type classification
  description?: string;  // Detailed description of document content/purpose
  // S3 Object Tags (searchable/filterable)
  project?: string;      // Project identifier (e.g., "fastpass", "sprkz")
  client?: string;       // Client identifier (e.g., "acme-pharma")
}
```

**Storage Strategy:**
- **label** and **description**: Stored as S3 user-defined metadata (travels with the object, retrieved automatically, up to 2KB total)
- **project** and **client**: Stored as S3 object tags (searchable, filterable, can be used in IAM policies and lifecycle rules)

### 2. API Endpoints

#### Enhanced PDF Upload (POST /api/pdfs)

**Changes:**
- Accepts optional form fields: `label`, `description`, `project`, `client`
- Stores label and description as S3 object metadata
- Stores project and client as S3 object tags
- Returns all metadata fields in the response

**Example Request:**
```bash
curl -X POST http://localhost:3000/api/pdfs \
  -F "file=@prescription.pdf" \
  -F "label=e-prescription" \
  -F "description=Electronic prescription for case #12345, Lisinopril 10mg" \
  -F "project=fastpass" \
  -F "client=acme-pharma"
```

**Example Response:**
```json
{
  "id": "pdf_abc123",
  "filename": "prescription.pdf",
  "size": 102400,
  "uploadedAt": "2025-10-29T03:15:00.000Z",
  "s3Key": "pdfs/pdf_abc123.pdf",
  "label": "e-prescription",
  "description": "Electronic prescription for case #12345, Lisinopril 10mg",
  "project": "fastpass",
  "client": "acme-pharma",
  "message": "PDF uploaded successfully"
}
```

#### New Metadata Update Endpoint (PATCH /api/pdfs/:id)

**Purpose:** Update metadata and tags after initial upload

**Features:**
- Supports partial updates (only update provided fields)
- Updates S3 metadata by copying object to itself (S3 limitation)
- Updates S3 tags while preserving other tags
- Updates in-memory store to reflect changes

**Example Request:**
```bash
curl -X PATCH http://localhost:3000/api/pdfs/pdf_abc123 \
  -H "Content-Type: application/json" \
  -d '{
    "label": "prior-auth",
    "description": "Updated prior authorization request",
    "project": "sprkz"
  }'
```

**Example Response:**
```json
{
  "id": "pdf_abc123",
  "filename": "prescription.pdf",
  "size": 102400,
  "uploadedAt": "2025-10-29T03:15:00.000Z",
  "s3Key": "pdfs/pdf_abc123.pdf",
  "label": "prior-auth",
  "description": "Updated prior authorization request",
  "project": "sprkz",
  "client": "acme-pharma",
  "message": "PDF metadata updated successfully"
}
```

#### Enhanced PDF Details (GET /api/pdfs/:id)

**Changes:**
- Fetches metadata (label, description) from S3 using `HeadObjectCommand`
- Fetches tags (project, client) from S3 using `GetObjectTaggingCommand`
- Returns enriched metadata in response along with presigned download URL

**Example Request:**
```bash
curl http://localhost:3000/api/pdfs/pdf_abc123
```

**Example Response:**
```json
{
  "id": "pdf_abc123",
  "filename": "prescription.pdf",
  "size": 102400,
  "uploadedAt": "2025-10-29T03:15:00.000Z",
  "s3Key": "pdfs/pdf_abc123.pdf",
  "label": "e-prescription",
  "description": "Electronic prescription for case #12345, Lisinopril 10mg",
  "project": "fastpass",
  "client": "acme-pharma",
  "downloadUrl": "https://s3.amazonaws.com/..."
}
```

#### Enhanced PDF List (GET /api/pdfs)

**Changes:**
- Returns all PDFs with their metadata fields
- Cached in-memory store includes all metadata for fast retrieval

### 3. Initialization and Persistence

#### Updated initializePDFStore() Function (index.ts:354-399)

**Changes:**
- Loads metadata from S3 on application startup
- Fetches object metadata (label, description) using `HeadObjectCommand`
- Fetches object tags (project, client) using `GetObjectTaggingCommand`
- Reconstructs full metadata objects and stores in memory
- Ensures persistence across deployments

**Benefits:**
- PDFs persist across container restarts
- Metadata and tags are preserved in S3
- Fast in-memory access after initial load

### 4. OpenAPI Documentation

#### New Schema Definitions (index.ts:186-204)

**PDFMetadataSchema:**
```typescript
const PDFMetadataSchema = t.Object({
  id: t.String(),
  filename: t.String(),
  size: t.Number(),
  uploadedAt: t.String(),
  s3Key: t.String(),
  label: t.Optional(t.String({
    description: 'Document type classification (e.g., "e-prescription", "prior-auth")'
  })),
  description: t.Optional(t.String({
    description: 'Detailed description of document content/purpose'
  })),
  project: t.Optional(t.String({
    description: 'Project identifier (e.g., "fastpass", "sprkz")'
  })),
  client: t.Optional(t.String({
    description: 'Client identifier (e.g., "acme-pharma", "med-corp")'
  })),
});
```

**PDFMetadataUpdateSchema:**
```typescript
const PDFMetadataUpdateSchema = t.Object({
  label: t.Optional(t.String({ description: 'Document type classification' })),
  description: t.Optional(t.String({ description: 'Detailed description' })),
  project: t.Optional(t.String({ description: 'Project identifier' })),
  client: t.Optional(t.String({ description: 'Client identifier' })),
});
```

#### Updated Endpoint Documentation

All PDF management endpoints now include:
- Proper request body schemas
- Comprehensive response schemas
- Detailed descriptions of metadata fields
- Examples in the interactive OpenAPI UI

### 5. AWS SDK Integration

#### New Imports (index.ts:5)
```typescript
import {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  DeleteObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  PutObjectTaggingCommand,    // New
  GetObjectTaggingCommand     // New
} from "@aws-sdk/client-s3";
```

## Technical Implementation Details

### S3 Metadata vs. Tags

| Feature | S3 Metadata | S3 Tags |
|---------|-------------|---------|
| **Fields** | `label`, `description` | `project`, `client` |
| **Storage** | User-defined metadata on object | Object tagging API |
| **Size Limit** | 2KB total per object | 10 tags per object, 256 chars per value |
| **Searchable** | No | Yes |
| **Use in IAM** | No | Yes |
| **Encoding** | ASCII only | UTF-8 |
| **Best For** | Descriptive information | Organizational categorization |

### Metadata Update Flow

When updating metadata (PATCH /api/pdfs/:id):

1. **For label/description updates:**
   - Fetch current object with `HeadObjectCommand`
   - Retrieve existing metadata
   - Download object body with `GetObjectCommand`
   - Re-upload object with `PutObjectCommand` and updated metadata
   - (S3 doesn't support metadata-only updates)

2. **For project/client updates:**
   - Fetch current tags with `GetObjectTaggingCommand`
   - Filter out old project/client tags
   - Add new project/client tags
   - Update tags with `PutObjectTaggingCommand`
   - (Preserves other tags that might exist)

3. **In-memory store update:**
   - Merge updates with existing metadata
   - Update pdfStore Map
   - Return updated metadata to client

## Standard Labels

Based on `METADATA.md`, the following standard labels are recommended:

| Label | Description | When to Use |
|-------|-------------|-------------|
| `e-prescription` | Electronic prescription document | Any eRx or prescription-related document |
| `prior-auth` | Prior authorization form | PA requests and approvals |
| `patient-consent` | Patient consent form | All consent and authorization forms |
| `insurance-card` | Insurance card image | Insurance verification documents |
| `medical-record` | Medical record or history | Patient medical history documents |
| `invoice` | Billing invoice | Financial/billing documents |
| `lab-report` | Laboratory or diagnostic report | Test results and diagnostic reports |
| `form` | Generic form document | Any structured form not covered above |
| `correspondence` | Communication document | Letters, faxes, secure messages |

## Standard Projects and Clients

### Project Tags

| Project | Description |
|---------|-------------|
| `fastpass` | FastPass eRx document workflow platform |
| `sprkz` | Sprkz document experience platform |
| `forms` | PDF form management and automation |
| `internal` | Internal company documents |

### Client Tags

Use client identifier or slug (lowercase, hyphenated):
- `acme-pharma`
- `medcorp-health`
- `regional-clinic-network`
- `zpaper-internal`

## HIPAA Compliance Notes

- Always use anonymized patient IDs in descriptions (never store PHI like names, SSNs, DOB in metadata)
- Server-side encryption is enabled for all S3 objects
- Metadata and tags are not encrypted separately from the object
- All access requires authentication
- Audit logging tracks all S3 operations

## Benefits of This Implementation

### For Metadata (label + description):
- ✅ Provides context when viewing/downloading individual files
- ✅ Preserves rich information without tag limits
- ✅ Doesn't clutter tag space with descriptive text
- ✅ Easy to read and understand document purpose
- ✅ Travels with the object automatically

### For Tags (project + client):
- ✅ Enable bulk operations on related documents
- ✅ Support cost allocation by project or client
- ✅ Allow IAM policies based on tags
- ✅ Enable automated lifecycle management
- ✅ Support compliance reporting and auditing
- ✅ Make it easy to find all documents for a specific client or project

## Testing

The implementation has been tested and verified:
- ✅ API starts successfully with all changes
- ✅ OpenAPI schemas validate correctly
- ✅ All endpoints compile without errors
- ✅ Backward compatible (existing PDFs without metadata work fine)

## Future Enhancements

Potential future improvements:
- Search/filter PDFs by label, project, or client
- Bulk metadata update operations
- Additional tag support (status, priority, compliance, environment)
- Query API for S3 tags (list all PDFs with project=fastpass)
- Metadata validation against standard labels
- Audit trail for metadata changes

## Files Modified

- `index.ts` - Main API implementation
  - Lines 5: Added S3 tagging imports
  - Lines 64-76: Updated PDFMetadata interface
  - Lines 186-204: Added OpenAPI schemas
  - Lines 354-399: Enhanced initializePDFStore()
  - Lines 589-735: Enhanced POST /api/pdfs
  - Lines 737-756: Enhanced GET /api/pdfs
  - Lines 758-837: Enhanced GET /api/pdfs/:id
  - Lines 839-956: Added PATCH /api/pdfs/:id

## Related Documentation

- `METADATA.md` - Complete metadata and tagging strategy
- `CLAUDE.md` - Project architecture and development guidelines
- OpenAPI docs at `/openapi` - Interactive API documentation
