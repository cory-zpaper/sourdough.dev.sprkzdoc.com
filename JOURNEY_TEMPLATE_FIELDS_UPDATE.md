# Journey Template Fields Update

**Date:** October 28, 2025
**Author:** Claude Code
**Issue:** JourneyMan journey templates not persisting s3Id, formName, and workflow fields

## Problem

The JourneyMan frontend was attempting to save journey templates with the following fields:
- `name` (mapped from `templateName`)
- `description`
- `s3Id` (PDF document identifier)
- `formName` (PDF filename)
- `workflow` (array of workflow steps)

However, the Sourdough backend's `JourneyTemplate` interface and schema only supported:
- `name`
- `description`
- `channels`

This caused data loss when saving journey templates from the JourneyMan workflow builder.

## Solution

Added three new optional fields to both the TypeScript interface and the validation schema to support JourneyMan's data model.

## Changes Made

### 1. Updated JourneyTemplate Interface

**File:** `index.ts`
**Location:** Lines 122-133

**Before:**
```typescript
interface JourneyTemplate extends BaseTemplate {
  name?: string;
  description?: string;
  channels?: Array<{
    roleId?: string;
    channelTemplateId?: string;
  }>;
}
```

**After:**
```typescript
interface JourneyTemplate extends BaseTemplate {
  name?: string;
  description?: string;
  s3Id?: string;  // PDF document identifier
  formName?: string;  // PDF filename
  workflow?: any[];  // Workflow steps array
  channels?: Array<{
    roleId?: string;
    channelTemplateId?: string;  // Must exist in channel-templates table
  }>;
}
```

### 2. Updated JourneyTemplateSchema

**File:** `index.ts`
**Location:** Lines 240-252

**Before:**
```typescript
const JourneyTemplateSchema = t.Object({
  id: t.String(),
  name: t.Optional(t.String()),
  description: t.Optional(t.String()),
  channels: t.Optional(t.Array(JourneyChannelSchema)),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});
```

**After:**
```typescript
const JourneyTemplateSchema = t.Object({
  id: t.String(),
  name: t.Optional(t.String()),
  description: t.Optional(t.String()),
  s3Id: t.Optional(t.String()),
  formName: t.Optional(t.String()),
  workflow: t.Optional(t.Array(t.Any())),
  channels: t.Optional(t.Array(JourneyChannelSchema)),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});
```

## Field Descriptions

### `s3Id` (optional string)
- **Purpose:** Stores the PDF document identifier from the Sourdough PDF management system
- **Source:** Selected from `GET /api/pdfs` in JourneyMan workflow builder
- **Example:** `"pdf_0c456ecf-7853-4291-a203-fb83e0fba6a6"`

### `formName` (optional string)
- **Purpose:** Stores the PDF filename for display purposes
- **Source:** The `filename` field from the PDF API response
- **Example:** `"patient-enrollment-form.pdf"`

### `workflow` (optional array)
- **Purpose:** Stores the complete workflow configuration with all steps
- **Structure:** Array of step objects containing:
  - `id`: Unique step identifier
  - `stepNumber`: Sequence number
  - `stepName`: Human-readable step name
  - `config`: Step configuration (user steps, webhook steps, etc.)
- **Example:**
  ```json
  [
    {
      "id": "step-1",
      "stepNumber": 1,
      "stepName": "Patient fills enrollment form",
      "config": {
        "type": "user",
        "role": "patient",
        "notificationChannels": ["email", "sms"]
      }
    }
  ]
  ```

## Testing

### Test Command
```bash
curl -X POST https://sourdough.dev.sprkzdoc.com/api/journeys \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Journey with PDF",
    "description": "Testing s3Id, formName, and workflow fields",
    "s3Id": "pdf_test_123",
    "formName": "test-form.pdf",
    "workflow": [
      {
        "id": "step-1",
        "stepNumber": 1,
        "stepName": "Patient fills form",
        "config": {
          "type": "user",
          "role": "patient"
        }
      }
    ]
  }'
```

### Test Results
✅ **CREATE:** Journey created successfully with all fields
✅ **RETRIEVE:** GET request returns all fields including s3Id, formName, and workflow
✅ **PERSIST:** All fields stored correctly in DynamoDB

### Sample Response
```json
{
  "id": "journey_379ad65d-c48c-4739-ac55-606974c8133e",
  "name": "Test Journey with PDF",
  "description": "Testing s3Id, formName, and workflow fields",
  "s3Id": "pdf_test_123",
  "formName": "test-form.pdf",
  "workflow": [
    {
      "id": "step-1",
      "stepNumber": 1,
      "stepName": "Patient fills form",
      "config": {
        "type": "user",
        "role": "patient"
      }
    }
  ],
  "createdAt": "2025-10-28T21:37:37.261Z",
  "updatedAt": "2025-10-28T21:37:37.261Z"
}
```

## Deployment

**Date:** October 28, 2025, 21:37 UTC
**Status:** Successfully deployed to production
**Service URL:** https://sourdough.dev.sprkzdoc.com
**ECS Task Revision:** 17

## Backward Compatibility

✅ **Fully backward compatible** - All new fields are optional
✅ **Existing journey templates** - Will continue to work without these fields
✅ **API contracts** - No breaking changes to existing endpoints

## Impact

### JourneyMan Frontend
- ✅ Can now successfully save journey templates with PDF information
- ✅ Workflow steps persist correctly across save/load cycles
- ✅ Template list displays correct form names

### Sourdough Backend
- ✅ Accepts and validates new fields
- ✅ Stores all fields in DynamoDB
- ✅ Returns all fields in GET requests
- ✅ OpenAPI schema updated automatically via TypeBox

## Files Modified

1. **`/home/cnewey/development/sourdough/index.ts`**
   - Lines 122-133: JourneyTemplate interface
   - Lines 240-252: JourneyTemplateSchema validation

2. **Backup Created:**
   - `index.ts.backup-YYYYMMDD-HHMMSS`

## Related Documentation

- **JourneyMan PRD:** `/home/shawnstorie/JourneyMan/PRD.md`
- **Frontend Implementation:** `/home/shawnstorie/JourneyMan/frontend/src/pages/WorkflowBuilder.tsx`
- **API Integration:** `/home/shawnstorie/JourneyMan/frontend/src/api/journeys.ts`

## Notes

- The `workflow` field uses `t.Any()` for maximum flexibility, allowing any workflow step structure
- Consider adding more specific TypeBox validation for the workflow array structure in the future
- The `s3Id` should reference valid PDFs from the `/api/pdfs` endpoint
- No validation is currently enforced on the `s3Id` → this could be added if needed

## Future Considerations

### Possible Enhancements
1. **Validation:** Add foreign key validation for `s3Id` (verify PDF exists)
2. **Workflow Schema:** Create detailed TypeBox schema for workflow steps
3. **Migration:** Consider migrating existing templates to populate these fields
4. **Indexing:** Add DynamoDB GSI on `s3Id` for querying templates by PDF

---

**Status:** ✅ Complete
**Verified:** Journey template persistence working correctly in JourneyMan
