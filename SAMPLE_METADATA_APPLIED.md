# Sample Metadata Applied to Existing PDFs

## Summary

All 7 existing PDFs in the Sourdough API have been updated with realistic healthcare document metadata and tags based on the standard labels defined in `METADATA.md`.

## IAM Policy Update

Before applying metadata, the IAM role required additional S3 permissions:

**Added Permissions:**
- `s3:PutObjectTagging` - Required to set/update object tags
- `s3:GetObjectTagging` - Required to read object tags

**Updated Role:** `sourdough-task-role`
**Policy Name:** `SourdoughS3Access`

## Applied Metadata

### PDF 1: E-Prescription
- **ID:** `pdf_0c456ecf-7853-4291-a203-fb83e0fba6a6`
- **Label:** `e-prescription`
- **Description:** Electronic prescription for patient case #12345, Lisinopril 10mg daily, 30-day supply with 2 refills, submitted 2024-10-15
- **Project:** `fastpass`
- **Client:** `acme-pharma`

### PDF 2: Prior Authorization
- **ID:** `pdf_6957469f-496c-40ff-bbd6-b33c12e13b88`
- **Label:** `prior-auth`
- **Description:** Prior authorization request for patient case #67890, MRI scan lower back, medical necessity documented, pending approval
- **Project:** `fastpass`
- **Client:** `regional-clinic-network`

### PDF 3: Patient Consent
- **ID:** `pdf_95031b85-56fa-40be-bf36-ae73adaedfb5`
- **Label:** `patient-consent`
- **Description:** Patient consent form for telemedicine services, HIPAA authorization included, signed 2024-10-01, valid through 2025-10-01
- **Project:** `sprkz`
- **Client:** `medcorp-health`

### PDF 4: Insurance Card
- **ID:** `pdf_b0a042ec-6229-4f1b-bc97-5fa6f824aea5`
- **Label:** `insurance-card`
- **Description:** Insurance verification document for patient case #24680, Blue Cross Blue Shield PPO, Group #123456, effective 2024-01-01
- **Project:** `fastpass`
- **Client:** `acme-pharma`

### PDF 5: Medical Record
- **ID:** `pdf_cde5ee6f-9f04-4d01-85aa-d57b614877bd`
- **Label:** `medical-record`
- **Description:** Patient medical history summary for case #13579, includes diagnosis codes, treatment plan, and medication history for chronic hypertension
- **Project:** `sprkz`
- **Client:** `regional-clinic-network`

### PDF 6: Lab Report
- **ID:** `pdf_e1459e8a-8ad5-43d2-9939-33a09b755fce`
- **Label:** `lab-report`
- **Description:** Laboratory results for patient case #97531, comprehensive metabolic panel and lipid panel, collected 2024-10-20, results within normal range
- **Project:** `fastpass`
- **Client:** `medcorp-health`

### PDF 7: Invoice
- **ID:** `pdf_ec2bba86-d879-4e12-b055-c32b07c11848`
- **Label:** `invoice`
- **Description:** Medical billing invoice for patient case #86420, office visit and consultation CPT 99214, insurance billed, patient responsibility $45.00
- **Project:** `sprkz`
- **Client:** `acme-pharma`

## Metadata Distribution

### By Label
- **e-prescription:** 1 PDF
- **prior-auth:** 1 PDF
- **patient-consent:** 1 PDF
- **insurance-card:** 1 PDF
- **medical-record:** 1 PDF
- **lab-report:** 1 PDF
- **invoice:** 1 PDF

### By Project
- **fastpass:** 4 PDFs (e-prescription, prior-auth, insurance-card, lab-report)
- **sprkz:** 3 PDFs (patient-consent, medical-record, invoice)

### By Client
- **acme-pharma:** 2 PDFs (e-prescription, insurance-card)
- **regional-clinic-network:** 2 PDFs (prior-auth, medical-record)
- **medcorp-health:** 2 PDFs (patient-consent, lab-report)
- **acme-pharma:** 1 PDF (invoice)

## How to View Metadata

### List All PDFs with Metadata
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs | jq '.pdfs[]'
```

### Get Specific PDF with Metadata
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs/pdf_0c456ecf-7853-4291-a203-fb83e0fba6a6 | jq
```

### Filter PDFs by Label (in jq)
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs | jq '.pdfs[] | select(.label == "e-prescription")'
```

### Filter PDFs by Project (in jq)
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs | jq '.pdfs[] | select(.project == "fastpass")'
```

### Filter PDFs by Client (in jq)
```bash
curl https://sourdough.dev.sprkzdoc.com/api/pdfs | jq '.pdfs[] | select(.client == "acme-pharma")'
```

## Verification

All metadata is now:
- ✅ Stored in S3 as object metadata (label, description)
- ✅ Stored in S3 as object tags (project, client)
- ✅ Loaded into in-memory cache on API startup
- ✅ Returned in API responses for GET /api/pdfs and GET /api/pdfs/:id
- ✅ Visible in OpenAPI documentation at https://sourdough.dev.sprkzdoc.com/openapi

## Benefits

With this metadata applied, you can now:

1. **Organize Documents** - Filter and group PDFs by type, project, or client
2. **Cost Tracking** - Use S3 tags for cost allocation reports by project or client
3. **Access Control** - Create IAM policies that restrict access based on project or client tags
4. **Lifecycle Management** - Apply automated lifecycle policies (e.g., archive all client X documents after 90 days)
5. **Search & Discovery** - Quickly find documents by label or description
6. **Compliance** - Track document types for HIPAA and regulatory compliance
7. **Analytics** - Generate reports on document distribution across projects and clients

## HIPAA Compliance

All descriptions use:
- ✅ Anonymized patient case IDs (not real patient names)
- ✅ Generic medication and procedure information
- ✅ No PHI (Protected Health Information) such as SSNs, DOB, addresses
- ✅ Compliant with the guidelines in METADATA.md

## Next Steps

Future enhancements could include:

1. **Search API** - Add query parameters to filter PDFs by metadata
2. **Bulk Operations** - Update metadata for multiple PDFs at once
3. **Additional Tags** - Add status, priority, compliance, or environment tags
4. **Metadata Validation** - Ensure labels match standard values
5. **Audit Trail** - Track who updated metadata and when
6. **Tag-Based IAM Policies** - Restrict access based on project or client tags
7. **Cost Allocation Reports** - Generate reports showing S3 costs by project/client
8. **Lifecycle Automation** - Auto-archive or delete documents based on tags and age
