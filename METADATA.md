# S3 Metadata and Tagging Strategy

## Overview

This document outlines the strategy for storing metadata and tags with files in S3 buckets for healthcare document workflows.

## Architecture

### Metadata (User-Defined)
**Purpose**: Store descriptive information that travels with the object

**Fields**:
- **label**: Short classification of the document type
- **description**: Detailed description of the document content/purpose

**Characteristics**:
- Up to 2KB per object
- Retrieved automatically with object
- ASCII only
- Not searchable/indexed
- Best for information you want to read when accessing the file

**Use Cases**:
- Storing human-readable document descriptions
- Recording document context that doesn't need to be searched
- Maintaining audit trail information
- Preserving document metadata that originated from external systems

### Tags (Object Tags)
**Purpose**: Enable filtering, organization, cost tracking, and access control

**Fields**:
- **project**: Project identifier (e.g., `fastpass`, `sprkz`)
- **client**: Client identifier (e.g., `acme-pharma`, `med-corp`)

**Characteristics**:
- Up to 10 tags per object
- Searchable and filterable
- Used in IAM policies and lifecycle rules
- Max 256 characters per value
- Best for organizational categorization

**Use Cases**:
- Filtering documents by project or client
- Cost allocation reporting
- Automated lifecycle policies (e.g., archive all client X documents after 90 days)
- Access control (e.g., IAM policies restricting access by project tag)
- Batch operations on groups of documents
- Analytics and reporting

## Metadata Schema

### Standard Labels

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

### Description Guidelines

Descriptions should include:
- **Patient/case reference**: Use anonymized IDs for HIPAA compliance
- **Document purpose**: What the document is for
- **Key content**: Brief summary of important information
- **Dates**: Relevant service dates or time periods
- **Special notes**: Any handling requirements or important context

**Examples**:
- `Electronic prescription for case #12345, Lisinopril 10mg, 30-day supply, submitted 2024-10-15`
- `Prior authorization request for case #67890, MRI scan lower back, pending approval`
- `Patient consent form for telemedicine services, signed 2024-10-01, valid through 2025-10-01`

## Tag Schema

### Project Tags

| Project Value | Description |
|---------------|-------------|
| `fastpass` | FastPass eRx document workflow platform |
| `sprkz` | Sprkz document experience platform |
| `forms` | PDF form management and automation |
| `internal` | Internal company documents |

### Client Tags

Use the client's identifier or slug (lowercase, hyphenated):
- `acme-pharma`
- `medcorp-health`
- `regional-clinic-network`
- `zpaper-internal`

### Additional Recommended Tags

Consider adding these tags as needed:
- **status**: `pending`, `approved`, `rejected`, `archived`
- **priority**: `urgent`, `standard`, `low`
- **compliance**: `hipaa`, `phi`, `non-phi`
- **environment**: `production`, `staging`, `development`

## Benefits of This Approach

**Metadata (label + description)**:
- Provides context when viewing/downloading individual files
- Preserves rich information without tag limits
- Doesn't clutter tag space with descriptive text
- Easy to read and understand document purpose

**Tags (project + client + optional)**:
- Enable bulk operations on related documents
- Support cost allocation by project or client
- Allow IAM policies based on tags
- Enable automated lifecycle management
- Support compliance reporting and auditing
- Make it easy to find all documents for a specific client or project

## HIPAA Compliance Notes

- Always use anonymized patient IDs in descriptions (never store PHI like names, SSNs, DOB in metadata)
- Enable encryption at rest (server-side encryption)
- Use secure, authenticated access only
- Consider using tags for data classification (e.g., `compliance=phi`)
- Implement audit logging for all S3 access
- Metadata and tags are not encrypted separately from the object, so treat them as potentially sensitive
