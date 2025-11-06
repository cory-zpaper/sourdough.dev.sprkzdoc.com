# Plan: Metadata Section Update Endpoints

**Date:** October 31, 2025
**Status:** Planning Phase - No Code Changes Yet
**Related Documents:** PDF_METADATA_SCHEMA.md, METADATA_API.md

## Executive Summary

Add RESTful endpoints to allow partial updates of specific metadata sections (summary, template, stampz, workflow, erxStickers, pdfInfo, fieldAssignments) without requiring the entire metadata object to be sent.

## Problem Statement

**Current Situation:**
- The existing `POST /api/pdfs/:id/metadata` endpoint requires sending the entire metadata object
- To update just one field (e.g., `workflow.currentStep`), clients must:
  1. GET the entire metadata object
  2. Modify the desired section
  3. POST the entire object back

**Issues:**
- Race conditions when multiple processes update different sections simultaneously
- Unnecessary data transfer for small updates
- Risk of accidentally overwriting other sections
- More complex client code

**Desired State:**
- Ability to update individual metadata sections independently
- Atomic updates per section
- Simpler client code
- Better performance for partial updates

## Current API Structure

### Existing Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/pdfs/:id/metadata` | Create or replace entire metadata object |
| GET | `/api/pdfs/:id/metadata` | Retrieve entire metadata object |
| DELETE | `/api/pdfs/:id/metadata` | Delete entire metadata record |
| GET | `/api/metadata` | List all metadata records |

### Current Metadata Structure

```typescript
interface PDFMetadataRecord {
  s3Key: string;
  metadata: {
    summary?: Record<string, any>;
    template?: Record<string, any>;
    stampz?: Record<string, any>;
    workflow?: Record<string, any>;
    erxStickers?: Record<string, any>;
    pdfInfo?: Record<string, any>;
    fieldAssignments?: Record<string, any>;
  };
  createdAt: string;
  updatedAt: string;
}
```

## Proposed Solution

### Option A: Nested Resource Routes (Recommended)

Treat each metadata section as a nested resource under the PDF.

#### New Endpoints

| Method | Path | Purpose | HTTP Semantics |
|--------|------|---------|----------------|
| GET | `/api/pdfs/:id/metadata/:section` | Get specific metadata section | 200, 404 |
| PUT | `/api/pdfs/:id/metadata/:section` | Replace entire section | 200, 201, 404 |
| PATCH | `/api/pdfs/:id/metadata/:section` | Merge updates into section | 200, 201, 404 |
| DELETE | `/api/pdfs/:id/metadata/:section` | Remove section (set to undefined) | 200, 404 |

**Valid section names:**
- `summary`
- `template`
- `stampz`
- `workflow`
- `erxStickers`
- `pdfInfo`
- `fieldAssignments`

#### Examples

```bash
# Get just the workflow section
GET /api/pdfs/pdf_abc123/metadata/workflow
Response: { "currentStep": "review", "assignedTo": "user_001" }

# Replace the workflow section
PUT /api/pdfs/pdf_abc123/metadata/workflow
Body: { "currentStep": "complete", "completedAt": "2025-10-31T12:00:00Z" }

# Merge updates into workflow section (deep merge)
PATCH /api/pdfs/pdf_abc123/metadata/workflow
Body: { "currentStep": "complete" }  # Only updates currentStep, keeps other fields

# Remove the workflow section
DELETE /api/pdfs/pdf_abc123/metadata/workflow
```

### Option B: Query Parameter Approach (Alternative)

Use query parameters to specify which section to update.

#### Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/pdfs/:id/metadata?section=workflow` | Get specific section |
| PATCH | `/api/pdfs/:id/metadata?section=workflow` | Update specific section |

**Pros:**
- Fewer routes to add
- Consistent with existing `/api/pdfs/:id/metadata` pattern

**Cons:**
- Less RESTful
- Query parameters in PATCH/PUT are non-standard
- Harder to document in OpenAPI
- Less intuitive

### Option C: Bulk Section Update Endpoint (Complementary)

Add an endpoint for updating multiple sections atomically.

```bash
PATCH /api/pdfs/:id/metadata/sections
Body: {
  "workflow": { "currentStep": "complete" },
  "summary": { "status": "processed" }
}
```

**Use Case:** When a client needs to update multiple sections in one operation (e.g., completing a workflow step and updating status).

## Recommended Approach

**Primary:** Option A (Nested Resource Routes)
**Supplementary:** Option C (Bulk Updates) - Add later if needed

### Rationale

1. **RESTful Design:** Aligns with REST principles for nested resources
2. **Clear Semantics:** PUT = replace, PATCH = merge, DELETE = remove
3. **OpenAPI Support:** Easy to document with path parameters
4. **Intuitive:** Follows common API patterns
5. **Scalable:** Easy to add validation per section later
6. **Atomic:** Each section update is independent

## Implementation Plan

### Phase 1: Core Section Endpoints

#### 1.1 Add Route Parameter Validation

```typescript
const VALID_METADATA_SECTIONS = [
  'summary', 'template', 'stampz', 'workflow',
  'erxStickers', 'pdfInfo', 'fieldAssignments'
] as const;

type MetadataSectionName = typeof VALID_METADATA_SECTIONS[number];
```

#### 1.2 Implement GET /api/pdfs/:id/metadata/:section

**Purpose:** Retrieve a specific metadata section

**Request:**
- Path params: `id` (PDF ID), `section` (section name)

**Response:**
- 200: Section object (or null if not set)
- 404: PDF metadata not found OR invalid section name
- 500: Database error

**Logic:**
1. Validate section name against allowed list
2. Fetch metadata record from DynamoDB
3. Return `metadata[section]` value
4. Return null if section is undefined

**Example:**
```bash
GET /api/pdfs/pdf_abc123/metadata/workflow
Response: { "currentStep": "review", "assignedTo": "user_001" }
```

#### 1.3 Implement PUT /api/pdfs/:id/metadata/:section

**Purpose:** Replace an entire metadata section

**Request:**
- Path params: `id`, `section`
- Body: New section object (any valid JSON)

**Response:**
- 200: Section updated successfully (returns updated section)
- 201: Metadata record created and section set
- 400: Invalid section name or invalid JSON
- 500: Database error

**Logic:**
1. Validate section name
2. Validate body is a valid JSON object
3. Get existing metadata record (or create if doesn't exist)
4. Set `metadata[section] = body`
5. Update `updatedAt` timestamp
6. Save to DynamoDB
7. Return updated section

**Behavior:**
- Completely replaces the section (existing fields are lost)
- Creates metadata record if it doesn't exist
- Atomic operation

**Example:**
```bash
PUT /api/pdfs/pdf_abc123/metadata/workflow
Body: { "currentStep": "complete", "completedAt": "2025-10-31T12:00:00Z" }
Response: { "currentStep": "complete", "completedAt": "2025-10-31T12:00:00Z" }
```

#### 1.4 Implement PATCH /api/pdfs/:id/metadata/:section

**Purpose:** Merge updates into a metadata section (shallow merge)

**Request:**
- Path params: `id`, `section`
- Body: Partial section object

**Response:**
- 200: Section updated successfully (returns merged section)
- 201: Metadata record created and section set
- 400: Invalid section name or invalid JSON
- 404: Metadata record not found (if we decide not to auto-create)
- 500: Database error

**Logic:**
1. Validate section name
2. Validate body is a valid JSON object
3. Get existing metadata record
4. If section exists: merge `body` into `metadata[section]` (shallow merge)
5. If section doesn't exist: set `metadata[section] = body`
6. Update `updatedAt` timestamp
7. Save to DynamoDB
8. Return merged section

**Merge Behavior (Shallow):**
```javascript
// Before
metadata.workflow = { currentStep: "review", assignedTo: "user_001", startedAt: "..." }

// PATCH body
{ currentStep: "complete", completedAt: "2025-10-31T12:00:00Z" }

// After
metadata.workflow = {
  currentStep: "complete",     // Updated
  assignedTo: "user_001",      // Preserved
  startedAt: "...",            // Preserved
  completedAt: "2025-10-31..." // Added
}
```

**Question for Discussion:** Should we support deep merge or shallow merge?
- **Shallow merge:** Only top-level keys are merged (simpler, more predictable)
- **Deep merge:** Nested objects are merged recursively (more powerful, more complex)

**Recommendation:** Start with shallow merge, add deep merge flag later if needed.

**Example:**
```bash
PATCH /api/pdfs/pdf_abc123/metadata/workflow
Body: { "currentStep": "complete" }
Response: { "currentStep": "complete", "assignedTo": "user_001", "startedAt": "..." }
```

#### 1.5 Implement DELETE /api/pdfs/:id/metadata/:section

**Purpose:** Remove a metadata section

**Request:**
- Path params: `id`, `section`

**Response:**
- 200: Section removed successfully
- 404: Metadata record not found OR section doesn't exist
- 500: Database error

**Logic:**
1. Validate section name
2. Get existing metadata record
3. Set `metadata[section] = undefined` (or delete the key)
4. Update `updatedAt` timestamp
5. Save to DynamoDB
6. Return success message

**Behavior:**
- Removes the section from the metadata object
- Does not delete the entire metadata record
- Use `DELETE /api/pdfs/:id/metadata` to delete entire record

**Example:**
```bash
DELETE /api/pdfs/pdf_abc123/metadata/workflow
Response: { "message": "Section 'workflow' removed successfully" }
```

### Phase 2: Enhanced Features (Optional)

#### 2.1 Bulk Section Updates

Add endpoint for updating multiple sections atomically:

```
PATCH /api/pdfs/:id/metadata/sections
Body: {
  "workflow": { "currentStep": "complete" },
  "summary": { "status": "processed" },
  "pdfInfo": { "lastModified": "2025-10-31T12:00:00Z" }
}
```

#### 2.2 Deep Merge Option

Add query parameter for deep merge:

```
PATCH /api/pdfs/:id/metadata/:section?merge=deep
```

#### 2.3 Conditional Updates

Support conditional updates using ETags or timestamps:

```
PATCH /api/pdfs/:id/metadata/:section
If-Match: "etag-value"
```

#### 2.4 Field-Level Updates

For deeply nested updates within a section:

```
PATCH /api/pdfs/:id/metadata/:section/field
Example: PATCH /api/pdfs/:id/metadata/workflow/currentStep
```

## Schema Definitions

### TypeBox Schemas

```typescript
// Section name validation
const MetadataSectionSchema = t.Union([
  t.Literal('summary'),
  t.Literal('template'),
  t.Literal('stampz'),
  t.Literal('workflow'),
  t.Literal('erxStickers'),
  t.Literal('pdfInfo'),
  t.Literal('fieldAssignments')
]);

// Generic section value (any JSON object)
const MetadataSectionValueSchema = t.Any({
  description: 'Section content - structure depends on section type'
});

// Response schemas
const SectionGetResponseSchema = t.Union([
  t.Any({ description: 'Section content' }),
  t.Null({ description: 'Section not set' })
]);

const SectionUpdateResponseSchema = t.Object({
  section: t.String({ description: 'Section name that was updated' }),
  value: t.Any({ description: 'Updated section content' }),
  updatedAt: t.String({ description: 'ISO 8601 timestamp' })
});

const SectionDeleteResponseSchema = t.Object({
  message: t.String(),
  section: t.String(),
  updatedAt: t.String()
});
```

## Error Handling

### Error Scenarios

| Scenario | Status | Response |
|----------|--------|----------|
| Invalid section name | 400 | `{ "error": "Invalid section name. Must be one of: summary, template, ..." }` |
| PDF metadata not found | 404 | `{ "error": "Metadata not found for PDF: pdf_abc123" }` |
| Section not found (GET) | 200 | `null` (section is optional) |
| Invalid JSON body | 400 | `{ "error": "Invalid JSON in request body" }` |
| Body is not an object | 400 | `{ "error": "Section value must be a JSON object" }` |
| DynamoDB error | 500 | `{ "error": "Failed to update metadata section" }` |

### Validation Rules

1. **Section name:** Must be one of the 7 valid section names (case-sensitive)
2. **Request body:** Must be valid JSON object (not array, string, number, etc.)
3. **PDF ID:** Must be a non-empty string
4. **Merge depth:** Shallow merge by default (future: deep merge with flag)

## OpenAPI Documentation

### Path Parameters

```yaml
parameters:
  - name: id
    in: path
    required: true
    schema:
      type: string
    description: PDF ID (S3 key)
  - name: section
    in: path
    required: true
    schema:
      type: string
      enum: [summary, template, stampz, workflow, erxStickers, pdfInfo, fieldAssignments]
    description: Metadata section name
```

### Example OpenAPI Definitions

```yaml
/api/pdfs/{id}/metadata/{section}:
  get:
    tags:
      - Metadata
    summary: Get specific metadata section
    description: Retrieves a single section of PDF metadata
    parameters:
      - $ref: '#/components/parameters/pdfId'
      - $ref: '#/components/parameters/metadataSection'
    responses:
      200:
        description: Section retrieved successfully
        content:
          application/json:
            schema:
              oneOf:
                - type: object
                  description: Section content
                - type: null
                  description: Section not set

  put:
    tags:
      - Metadata
    summary: Replace metadata section
    description: Completely replaces a metadata section
    requestBody:
      required: true
      content:
        application/json:
          schema:
            type: object
            description: New section content
    responses:
      200:
        description: Section updated
      201:
        description: Metadata record created and section set
```

## Testing Strategy

### Unit Tests (Per Endpoint)

#### GET Tests
- ✅ Get existing section returns correct data
- ✅ Get non-existent section returns null
- ✅ Get with invalid section name returns 400
- ✅ Get when metadata doesn't exist returns 404

#### PUT Tests
- ✅ PUT to existing section replaces it
- ✅ PUT creates metadata record if doesn't exist
- ✅ PUT with invalid section name returns 400
- ✅ PUT with non-object body returns 400
- ✅ PUT updates `updatedAt` timestamp

#### PATCH Tests
- ✅ PATCH merges with existing section
- ✅ PATCH creates section if doesn't exist
- ✅ PATCH preserves unmodified fields
- ✅ PATCH with invalid section name returns 400
- ✅ PATCH updates `updatedAt` timestamp

#### DELETE Tests
- ✅ DELETE removes section
- ✅ DELETE preserves other sections
- ✅ DELETE with non-existent section returns 404
- ✅ DELETE updates `updatedAt` timestamp

### Integration Tests

1. **Full workflow:**
   - Create metadata with POST
   - Update section with PATCH
   - Get section with GET
   - Verify section updated, others unchanged
   - Delete section with DELETE
   - Verify section removed

2. **Concurrent updates:**
   - Update different sections simultaneously
   - Verify no data loss

3. **Race condition:**
   - Two PATCH requests to same section
   - Verify last write wins (or implement locking)

### curl Test Commands

```bash
# Setup: Create initial metadata
curl -X POST https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata \
  -H "Content-Type: application/json" \
  -d '{"workflow": {"step": 1}, "summary": {"status": "pending"}}'

# Test 1: GET section
curl https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata/workflow
# Expected: {"step": 1}

# Test 2: PATCH section
curl -X PATCH https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata/workflow \
  -H "Content-Type: application/json" \
  -d '{"step": 2, "updatedBy": "user_001"}'
# Expected: {"step": 2, "updatedBy": "user_001"}

# Test 3: PUT section (replace)
curl -X PUT https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata/workflow \
  -H "Content-Type: application/json" \
  -d '{"step": 3}'
# Expected: {"step": 3}  (updatedBy is gone)

# Test 4: DELETE section
curl -X DELETE https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata/workflow
# Expected: {"message": "Section removed", ...}

# Test 5: Verify summary unchanged
curl https://sourdough.dev.sprkzdoc.com/api/pdfs/test_001/metadata/summary
# Expected: {"status": "pending"}  (unchanged)
```

## Database Considerations

### DynamoDB Operations

**Current approach:**
- Each update fetches full record, modifies section, saves full record

**Potential optimization (future):**
- Use DynamoDB UpdateExpression to update specific attributes
- Reduces bandwidth and improves concurrency

**Example UpdateExpression:**
```javascript
{
  UpdateExpression: 'SET metadata.#section = :value, updatedAt = :now',
  ExpressionAttributeNames: { '#section': sectionName },
  ExpressionAttributeValues: { ':value': sectionValue, ':now': now }
}
```

### Atomicity

- Each section update is atomic at the section level
- No transaction support across multiple sections (DynamoDB limitation)
- For cross-section atomicity, use bulk update endpoint (Phase 2)

## Migration & Backwards Compatibility

### No Breaking Changes

- Existing endpoints remain unchanged
- New endpoints are purely additive
- Existing clients continue to work

### Client Migration Path

**Before (full update):**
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

**After (section update):**
```javascript
// Update just the workflow section
await fetch('/api/pdfs/pdf_123/metadata/workflow', {
  method: 'PATCH',
  body: JSON.stringify({ currentStep: 'complete' })
});
```

## Performance Considerations

### Benefits

- **Reduced payload size:** Only send modified section
- **Reduced bandwidth:** Don't fetch/send entire metadata object
- **Better concurrency:** Independent section updates don't conflict
- **Simpler client code:** No need to fetch-modify-push pattern

### Trade-offs

- **More routes:** 4 new routes × 7 sections = conceptually more endpoints
- **Additional validation:** Must validate section names
- **Slightly more complex backend:** Section-specific logic

### Optimization Opportunities

1. **Caching:** Cache frequently accessed sections
2. **Batch operations:** Bulk section updates (Phase 2)
3. **DynamoDB UpdateExpression:** Direct attribute updates (reduces read/write units)

## Documentation Updates Required

### Files to Update

1. **index.ts**
   - Add new route handlers
   - Add validation helper functions
   - Add TypeBox schemas
   - Add OpenAPI documentation

2. **METADATA_API.md**
   - Document new endpoints
   - Add usage examples
   - Update "Testing" section

3. **PDF_METADATA_SCHEMA.md**
   - Add section-level access patterns
   - Update examples
   - Document merge behavior

4. **New file: METADATA_SECTION_API.md** (optional)
   - Detailed guide for section endpoints
   - Examples for each section type
   - Best practices

## Security Considerations

### Authorization (Future)

Currently no authentication, but future considerations:

1. **Per-section permissions:** Different roles can update different sections
2. **Audit logging:** Track who updated which section
3. **Rate limiting:** Per-endpoint rate limits

### Input Validation

1. **Section name:** Whitelist validation (prevent injection)
2. **JSON structure:** Validate is object (not string/array/etc.)
3. **Size limits:** Respect DynamoDB 400KB item limit
4. **Nested depth:** Consider limiting object nesting depth

## Open Questions

### 1. Merge Behavior

**Question:** Should PATCH use shallow or deep merge?

**Options:**
- A) Shallow merge (recommended for MVP)
- B) Deep merge always
- C) Configurable via query param: `?merge=deep`

**Recommendation:** Start with shallow, add deep later if needed.

### 2. Auto-create Behavior

**Question:** Should PATCH/PUT create metadata record if it doesn't exist?

**Options:**
- A) Yes, auto-create (convenience, matches POST behavior)
- B) No, return 404 (stricter, prevents typos)

**Recommendation:** Auto-create for PUT (replace semantics), 404 for PATCH (requires existing data).

### 3. NULL vs Undefined

**Question:** How should we represent "section not set"?

**Options:**
- A) Return `null` in GET responses
- B) Return `404` when section doesn't exist
- C) Return empty object `{}`

**Recommendation:** Return `null` (explicitly indicates "not set" vs "doesn't exist").

### 4. Validation

**Question:** Should we validate section content structure?

**Current:** No validation, accept any JSON object
**Future:** Add per-section validation schemas as field shapes are finalized

**Recommendation:** No validation for MVP, add incrementally as schemas are defined.

## Timeline Estimate

### Phase 1: Core Implementation

| Task | Estimate | Priority |
|------|----------|----------|
| Add route handlers | 2-3 hours | P0 |
| Add validation logic | 1 hour | P0 |
| Add TypeBox schemas | 1 hour | P0 |
| Update OpenAPI docs | 1 hour | P0 |
| Manual testing | 1 hour | P0 |
| Update documentation | 1-2 hours | P0 |
| Deploy | 15 minutes | P0 |
| **Total** | **7-9 hours** | |

### Phase 2: Enhancements (Optional)

| Task | Estimate | Priority |
|------|----------|----------|
| Bulk section updates | 2 hours | P1 |
| Deep merge support | 1-2 hours | P2 |
| Automated tests | 3-4 hours | P1 |
| DynamoDB optimization | 2-3 hours | P2 |

## Success Criteria

✅ All 4 new endpoints (GET, PUT, PATCH, DELETE) are implemented
✅ Section names are validated against whitelist
✅ Partial updates work correctly (don't affect other sections)
✅ OpenAPI documentation is complete and accurate
✅ Manual testing confirms expected behavior
✅ Documentation is updated
✅ No breaking changes to existing endpoints
✅ Deployed successfully to production

## Next Steps

1. **Review this plan** - Get feedback on approach
2. **Clarify open questions** - Make decisions on merge behavior, auto-create, etc.
3. **Begin implementation** - Start with GET endpoint as proof of concept
4. **Incremental deployment** - Deploy and test each endpoint before moving to next
5. **Documentation** - Update docs as implementation progresses
6. **Testing** - Manual testing followed by automated tests

---

**Status:** ✅ Planning Complete - Ready for Review
**Estimated Implementation Time:** 7-9 hours
**Recommended Approach:** Option A (Nested Resource Routes)
