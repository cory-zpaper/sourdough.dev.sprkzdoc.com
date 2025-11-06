# Metadata Section API Documentation

**Date:** October 31, 2025
**Status:** Production Ready
**Base URL:** https://sourdough.dev.sprkzdoc.com

## Overview

The Metadata Section API allows you to update individual sections of PDF metadata without affecting other sections. This provides better performance, reduces race conditions, and simplifies client code.

## Valid Section Names

The following section names are supported:

- `summary` - Summary information about the PDF
- `template` - Template-related data and configuration
- `stampz` - Stamp/annotation data applied to the PDF
- `workflow` - Workflow state and progression data
- `erxStickers` - Electronic prescription stickers and markers
- `pdfInfo` - PDF document information and properties
- `fieldAssignments` - Field mapping and assignment data

## Endpoints

### 1. GET /api/pdfs/:id/metadata/:section

Retrieves a specific metadata section.

**Method:** `GET`

**Path Parameters:**
- `id` (required) - PDF ID (S3 key)
- `section` (required) - Section name (one of the valid section names)

**Response Codes:**
- `200` - Success (returns section content or `null` if not set)
- `400` - Invalid section name
- `404` - PDF metadata not found
- `500` - Server error

**Example Request:**
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata/workflow
```

**Example Response (200):**
```json
{
  "currentStep": "review",
  "assignedTo": "user_001",
  "startedAt": "2025-10-31T10:00:00Z"
}
```

**Example Response (Section Not Set):**
```json
null
```

**Example Response (400 - Invalid Section):**
```json
{
  "error": "Invalid section name. Must be one of: summary, template, stampz, workflow, erxStickers, pdfInfo, fieldAssignments"
}
```

---

### 2. PUT /api/pdfs/:id/metadata/:section

Replaces an entire metadata section with new content. Any existing fields in the section are overwritten.

**Method:** `PUT`

**Path Parameters:**
- `id` (required) - PDF ID (S3 key)
- `section` (required) - Section name

**Request Body:**
- Must be a JSON object
- Cannot be an array, string, number, or null

**Response Codes:**
- `200` - Section updated successfully
- `201` - Metadata record created and section set
- `400` - Invalid section name or invalid request body
- `500` - Server error

**Behavior:**
- Completely replaces the section (existing fields are lost)
- Creates metadata record if it doesn't exist
- Atomic operation per section
- Does not affect other sections

**Example Request:**
```bash
curl -X PUT https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata/workflow \
  -H "Content-Type: application/json" \
  -d '{
    "currentStep": "complete",
    "completedAt": "2025-10-31T12:00:00Z",
    "completedBy": "user_002"
  }'
```

**Example Response (200):**
```json
{
  "section": "workflow",
  "value": {
    "currentStep": "complete",
    "completedAt": "2025-10-31T12:00:00Z",
    "completedBy": "user_002"
  },
  "updatedAt": "2025-10-31T12:00:05.123Z"
}
```

**Before/After Example:**
```javascript
// Before PUT
metadata.workflow = {
  currentStep: "review",
  assignedTo: "user_001",
  startedAt: "2025-10-31T10:00:00Z"
}

// PUT request body
{
  currentStep: "complete",
  completedAt: "2025-10-31T12:00:00Z"
}

// After PUT (assignedTo and startedAt are GONE)
metadata.workflow = {
  currentStep: "complete",
  completedAt: "2025-10-31T12:00:00Z"
}
```

---

### 3. PATCH /api/pdfs/:id/metadata/:section

Merges updates into an existing metadata section using shallow merge. Preserves fields not included in the update.

**Method:** `PATCH`

**Path Parameters:**
- `id` (required) - PDF ID (S3 key)
- `section` (required) - Section name

**Request Body:**
- Must be a JSON object
- Only fields to update need to be included

**Response Codes:**
- `200` - Section updated successfully
- `201` - Metadata record created and section set
- `400` - Invalid section name or invalid request body
- `500` - Server error

**Behavior:**
- Shallow merge (top-level keys only)
- Preserves existing fields not in the request
- Creates section if it doesn't exist
- Creates metadata record if it doesn't exist
- Does not affect other sections

**Example Request:**
```bash
curl -X PATCH https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata/workflow \
  -H "Content-Type: application/json" \
  -d '{
    "currentStep": "complete",
    "completedAt": "2025-10-31T12:00:00Z"
  }'
```

**Example Response (200):**
```json
{
  "section": "workflow",
  "value": {
    "currentStep": "complete",
    "assignedTo": "user_001",
    "startedAt": "2025-10-31T10:00:00Z",
    "completedAt": "2025-10-31T12:00:00Z"
  },
  "updatedAt": "2025-10-31T12:00:05.123Z"
}
```

**Before/After Example:**
```javascript
// Before PATCH
metadata.workflow = {
  currentStep: "review",
  assignedTo: "user_001",
  startedAt: "2025-10-31T10:00:00Z"
}

// PATCH request body
{
  currentStep: "complete",
  completedAt: "2025-10-31T12:00:00Z"
}

// After PATCH (assignedTo and startedAt are PRESERVED)
metadata.workflow = {
  currentStep: "complete",      // Updated
  assignedTo: "user_001",       // Preserved
  startedAt: "2025-10-31T10:00:00Z",  // Preserved
  completedAt: "2025-10-31T12:00:00Z" // Added
}
```

**Shallow Merge Behavior:**

Nested objects are replaced, not merged:

```javascript
// Before
metadata.summary = {
  documentType: "prescription",
  counts: { pages: 1, fields: 10 }
}

// PATCH
{ counts: { pages: 2 } }

// After (counts.fields is LOST)
metadata.summary = {
  documentType: "prescription",
  counts: { pages: 2 }  // Entire counts object replaced
}
```

---

### 4. DELETE /api/pdfs/:id/metadata/:section

Removes a metadata section. Other sections remain unchanged.

**Method:** `DELETE`

**Path Parameters:**
- `id` (required) - PDF ID (S3 key)
- `section` (required) - Section name

**Response Codes:**
- `200` - Section removed successfully
- `400` - Invalid section name
- `404` - Metadata not found OR section doesn't exist
- `500` - Server error

**Behavior:**
- Removes only the specified section
- Does not delete the entire metadata record
- Other sections remain unchanged
- Use `DELETE /api/pdfs/:id/metadata` to delete entire record

**Example Request:**
```bash
curl -X DELETE https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_abc123/metadata/workflow
```

**Example Response (200):**
```json
{
  "message": "Section 'workflow' removed successfully",
  "section": "workflow",
  "updatedAt": "2025-10-31T12:00:05.123Z"
}
```

**Example Response (404 - Section Not Found):**
```json
{
  "error": "Section 'workflow' not found in metadata"
}
```

---

## Usage Patterns

### Pattern 1: Update Workflow Step

```bash
# Start a workflow
PATCH /api/pdfs/pdf_123/metadata/workflow
{ "currentStep": "review", "startedAt": "2025-10-31T10:00:00Z" }

# Progress the workflow
PATCH /api/pdfs/pdf_123/metadata/workflow
{ "currentStep": "approval" }

# Complete the workflow
PATCH /api/pdfs/pdf_123/metadata/workflow
{ "currentStep": "complete", "completedAt": "2025-10-31T12:00:00Z" }
```

### Pattern 2: Update Summary Status

```bash
# Update just the status
PATCH /api/pdfs/pdf_123/metadata/summary
{ "status": "processed" }
```

### Pattern 3: Replace Template Configuration

```bash
# Replace entire template config
PUT /api/pdfs/pdf_123/metadata/template
{
  "templateId": "template_v2",
  "version": "2.0",
  "appliedAt": "2025-10-31T12:00:00Z"
}
```

### Pattern 4: Clear Stamps

```bash
# Remove all stamps
DELETE /api/pdfs/pdf_123/metadata/stampz
```

### Pattern 5: Get Current Workflow State

```bash
# Check workflow status
GET /api/pdfs/pdf_123/metadata/workflow
```

---

## PUT vs PATCH Decision Guide

| Use Case | Method | Reason |
|----------|--------|--------|
| Update one field | PATCH | Preserves other fields |
| Update multiple fields | PATCH | Preserves untouched fields |
| Replace entire section | PUT | Clear intention to replace all |
| Reset section to known state | PUT | Ensures no stale data |
| Incremental updates | PATCH | Simpler, less data transfer |
| Configuration replacement | PUT | Ensures complete config |

**General Rule:** Use PATCH unless you specifically need to replace the entire section.

---

## Error Handling

### Common Errors

| Error | Cause | Solution |
|-------|-------|----------|
| "Invalid section name" | Section not in allowed list | Check spelling, use valid name |
| "Section value must be a JSON object" | Sent array/string/number | Send object: `{}` |
| "Metadata not found" | PDF ID doesn't exist | Create metadata first or check PDF ID |
| "Section not found" | DELETE on non-existent section | Check section exists with GET first |

### Validation Rules

1. **Section name:** Must be one of 7 valid names (case-sensitive)
2. **Request body (PUT/PATCH):** Must be JSON object `{}`, not array `[]` or primitive
3. **PDF ID:** Must be non-empty string
4. **Merge depth:** Shallow merge only (nested objects replaced, not merged)

---

## Best Practices

### 1. Use PATCH for Incremental Updates

```bash
# Good: Only send what changed
PATCH /api/pdfs/:id/metadata/workflow
{ "currentStep": "approval" }

# Bad: Fetching and resending entire section
GET /api/pdfs/:id/metadata/workflow
# ... modify locally ...
PUT /api/pdfs/:id/metadata/workflow
{ entire modified object }
```

### 2. Use PUT for Reset Operations

```bash
# Good: Clear intention to replace
PUT /api/pdfs/:id/metadata/template
{ "templateId": "new_template", "version": "1.0" }
```

### 3. Check Section Existence Before DELETE

```bash
# Get section first
response=$(curl -s GET /api/pdfs/:id/metadata/workflow)

if [ "$response" != "null" ]; then
  # Section exists, safe to delete
  curl -X DELETE /api/pdfs/:id/metadata/workflow
fi
```

### 4. Handle Shallow Merge Limitations

If you need deep merge, handle it client-side:

```javascript
// Get current section
const current = await fetch('/api/pdfs/pdf_123/metadata/summary').then(r => r.json());

// Deep merge
const updated = {
  ...current,
  counts: {
    ...current.counts,
    pages: 2  // Update just one nested field
  }
};

// Send merged result
await fetch('/api/pdfs/pdf_123/metadata/summary', {
  method: 'PATCH',
  body: JSON.stringify(updated)
});
```

### 5. Concurrent Updates to Different Sections

Safe - updates to different sections don't conflict:

```javascript
// These can run in parallel safely
Promise.all([
  fetch('/api/pdfs/pdf_123/metadata/workflow', {
    method: 'PATCH',
    body: JSON.stringify({ currentStep: 'complete' })
  }),
  fetch('/api/pdfs/pdf_123/metadata/summary', {
    method: 'PATCH',
    body: JSON.stringify({ status: 'processed' })
  })
]);
```

### 6. Concurrent Updates to Same Section

Last write wins - use optimistic locking if needed:

```javascript
// Both updates to workflow - last one wins
// Consider adding version field for optimistic locking
PATCH /api/pdfs/pdf_123/metadata/workflow
{ "version": 1, "currentStep": "approval" }
```

---

## Comparison with Full Metadata Endpoints

| Feature | Section Endpoints | Full Metadata Endpoint |
|---------|-------------------|------------------------|
| **Endpoint** | `/api/pdfs/:id/metadata/:section` | `/api/pdfs/:id/metadata` |
| **Update granularity** | Single section | Entire metadata object |
| **Data transfer** | Minimal (just one section) | Full object |
| **Concurrency** | Safe for different sections | Risk of overwriting |
| **Use case** | Incremental updates | Initial setup, full replacement |
| **Performance** | Better for small changes | Better for bulk changes |

---

## Migration from Full Metadata Endpoint

**Old Pattern:**
```javascript
// Fetch entire metadata
const metadata = await fetch('/api/pdfs/pdf_123/metadata').then(r => r.json());

// Modify workflow
metadata.metadata.workflow.currentStep = 'complete';

// Send entire object back
await fetch('/api/pdfs/pdf_123/metadata', {
  method: 'POST',
  body: JSON.stringify(metadata.metadata)
});
```

**New Pattern:**
```javascript
// Update just the workflow section
await fetch('/api/pdfs/pdf_123/metadata/workflow', {
  method: 'PATCH',
  body: JSON.stringify({ currentStep: 'complete' })
});
```

**Benefits:**
- 90% less data transferred
- No race conditions with other sections
- Simpler client code
- Better performance

---

## OpenAPI Documentation

All section endpoints are documented in the OpenAPI specification:

**View Interactive Docs:** https://sourdough.dev.sprkzdoc.com/openapi

**Look for:**
- Tag: "Metadata"
- Endpoints: `/api/pdfs/{id}/metadata/{section}`
- Methods: GET, PUT, PATCH, DELETE

---

## Testing

### Quick Test Script

```bash
#!/bin/bash
BASE_URL="https://sourdough.dev.sprkzdoc.com"
PDF_ID="test_sections_001"

# Create initial metadata
curl -X POST "$BASE_URL/api/pdfs/$PDF_ID/metadata" \
  -H "Content-Type: application/json" \
  -d '{"summary": {"documentType": "test"}}'

# Update workflow section (PATCH)
curl -X PATCH "$BASE_URL/api/pdfs/$PDF_ID/metadata/workflow" \
  -H "Content-Type: application/json" \
  -d '{"currentStep": "review", "startedAt": "2025-10-31T10:00:00Z"}'

# Get workflow section
curl "$BASE_URL/api/pdfs/$PDF_ID/metadata/workflow"

# Update workflow again (merge)
curl -X PATCH "$BASE_URL/api/pdfs/$PDF_ID/metadata/workflow" \
  -H "Content-Type: application/json" \
  -d '{"currentStep": "complete"}'

# Verify summary unchanged
curl "$BASE_URL/api/pdfs/$PDF_ID/metadata/summary"

# Delete workflow section
curl -X DELETE "$BASE_URL/api/pdfs/$PDF_ID/metadata/workflow"

# Clean up
curl -X DELETE "$BASE_URL/api/pdfs/$PDF_ID/metadata"
```

---

## Related Documentation

- **Schema Definition:** [PDF_METADATA_SCHEMA.md](./PDF_METADATA_SCHEMA.md)
- **Full Metadata API:** [METADATA_API.md](./METADATA_API.md)
- **Implementation Plan:** [PLAN_METADATA_SECTION_ENDPOINTS.md](./PLAN_METADATA_SECTION_ENDPOINTS.md)
- **OpenAPI Spec:** https://sourdough.dev.sprkzdoc.com/openapi/json

---

**Version:** 1.0
**Last Updated:** October 31, 2025
**Status:** ✅ Production Ready
