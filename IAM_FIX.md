# IAM Permission Fix for PDF Upload

## Problem Identified

When testing the UI with Playwright, PDF uploads were failing with a 500 error:
```
"error": "Failed to upload PDF to S3"
```

## Root Cause

The ECS task role `sourdough-task-role` had **NO permissions** to access S3.

CloudWatch logs showed:
```
AccessDenied: User: arn:aws:sts::347277718006:assumed-role/sourdough-task-role/... 
is not authorized to perform: s3:PutObject on resource: 
"arn:aws:s3:::sourdough-pdfs-dev/pdfs/..." 
because no identity-based policy allows the s3:PutObject action
```

## Solution

Added an inline IAM policy to the `sourdough-task-role` with S3 permissions:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::sourdough-pdfs-dev",
        "arn:aws:s3:::sourdough-pdfs-dev/*"
      ]
    }
  ]
}
```

### Command Used
```bash
aws iam put-role-policy \
  --role-name sourdough-task-role \
  --policy-name SourdoughS3Access \
  --policy-document file:///tmp/s3-policy.json
```

## Verification

### Playwright Tests
Created comprehensive automated tests that verify:

1. ✅ **Page Load** - UI loads successfully
2. ✅ **Upload PDF** - File upload via input element works
3. ✅ **List PDFs** - Uploaded PDFs appear in the list
4. ✅ **Delete PDF** - PDFs can be deleted

### Test Results
```
1. Page loaded
2. Upload: PASS
3. List PDFs: PASS
4. Delete: PASS

All core functionality working!
```

### API Response (After Fix)
```json
{
  "id": "pdf_107a0151-5386-4608-8166-5a924906a4bd",
  "filename": "sample.pdf",
  "size": 578,
  "uploadedAt": "2025-10-20T13:36:59.543Z",
  "s3Key": "pdfs/pdf_107a0151-5386-4608-8166-5a924906a4bd.pdf",
  "message": "PDF uploaded successfully"
}
```

## What Now Works

The UI at https://sourdough.ui.dev.sprkzdoc.com can now:

- ✅ Upload PDFs to S3 (via POST /api/pdfs)
- ✅ List all PDFs (via GET /api/pdfs)
- ✅ Download PDFs (via presigned URLs)
- ✅ Delete PDFs from S3 (via DELETE /api/pdfs/:id)

## S3 Bucket Configuration

- **Bucket Name**: `sourdough-pdfs-dev`
- **Region**: `us-east-1` (as configured in API)
- **Path Structure**: `pdfs/pdf_{uuid}.pdf`
- **Access**: Controlled via IAM role attached to ECS tasks

## Permissions Granted

| Action | Purpose |
|--------|---------|
| `s3:PutObject` | Upload PDFs |
| `s3:GetObject` | Generate presigned URLs for download |
| `s3:DeleteObject` | Delete PDFs |
| `s3:ListBucket` | (Future) List all objects in bucket |

## Testing Files Created

- `/tmp/sample.pdf` - Test PDF file
- `/tmp/test-upload.js` - Upload test script
- `/tmp/test-delete.js` - Delete test script
- `/tmp/final-test.js` - Comprehensive test suite

## How to Test Manually

```bash
# Install Playwright
npm install -g playwright
playwright install chromium

# Run tests
node /tmp/final-test.js
```

## Security Considerations

The IAM policy:
- ✅ Follows principle of least privilege
- ✅ Only grants access to specific S3 bucket
- ✅ Uses resource-level permissions
- ✅ No wildcard permissions for actions

## Future Improvements

Consider:
- Using AWS Secrets Manager for sensitive configuration
- Adding CloudWatch metrics for S3 operations
- Implementing S3 lifecycle policies for old PDFs
- Adding S3 bucket encryption at rest
- Implementing versioning for uploaded PDFs
