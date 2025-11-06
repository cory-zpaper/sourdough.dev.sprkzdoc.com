import * as Sentry from "@sentry/bun";
import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand, HeadObjectCommand, GetObjectCommand, PutObjectTaggingCommand, GetObjectTaggingCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";
import { pdf } from "pdf-to-img";
import sharp from "sharp";

// Initialize Sentry
const SENTRY_DSN = process.env.SENTRY_DSN;
const SENTRY_ENVIRONMENT = process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || "development";

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: SENTRY_ENVIRONMENT,
    tracesSampleRate: SENTRY_ENVIRONMENT === "production" ? 0.1 : 1.0, // 10% in prod, 100% in dev
    beforeSend(event, hint) {
      // Log errors to console in development
      if (SENTRY_ENVIRONMENT !== "production") {
        console.error("Sentry Event:", event);
        console.error("Sentry Hint:", hint);
      }
      return event;
    },
  });
  console.log(`✅ Sentry initialized (environment: ${SENTRY_ENVIRONMENT})`);
} else {
  console.log("⚠️  Sentry DSN not configured - error tracking disabled");
}

const VERSION = process.env.VERSION || "0.1.0";
const PORT = parseInt(process.env.PORT || "3000");

// AWS Configuration
const AWS_REGION = process.env.AWS_REGION || "us-east-1";
const S3_BUCKET_NAME = process.env.S3_BUCKET_NAME || "sourdough-pdfs";
const DYNAMODB_TABLE_NAME = process.env.DYNAMODB_TABLE_NAME || "pdf-metadata";

// Template DynamoDB Tables
const JOURNEY_TEMPLATES_TABLE = process.env.JOURNEY_TEMPLATES_TABLE || "sourdough-journey-templates-dev";
const CHANNEL_TEMPLATES_TABLE = process.env.CHANNEL_TEMPLATES_TABLE || "sourdough-channel-templates-dev";
const MESSAGE_TEMPLATES_TABLE = process.env.MESSAGE_TEMPLATES_TABLE || "sourdough-message-templates-dev";
const VIEWER_CONFIGS_TABLE = process.env.VIEWER_CONFIGS_TABLE || "sourdough-viewer-configs-dev";

// Instance DynamoDB Tables
const JOURNEYS_TABLE = process.env.JOURNEYS_TABLE || "sourdough-journeys-dev";
const WEBHOOKS_TABLE = process.env.WEBHOOKS_TABLE || "sourdough-webhooks-dev";
const ORGANIZATIONS_TABLE = process.env.ORGANIZATIONS_TABLE || "sourdough-organizations-dev";

// AWS Clients
const s3Client = new S3Client({ region: AWS_REGION });

const dynamoClient = new DynamoDBClient({ region: AWS_REGION });
const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true,
  },
});

// In-memory storage for PDF metadata (use a database in production)
interface PDFMetadata {
  id: string;
  filename: string;
  size: number;
  uploadedAt: string;
  s3Key: string;
  thumbnailUrl?: string; // Presigned URL for thumbnail image
  // S3 User-Defined Metadata (stored with object)
  label?: string;        // Document type classification (e.g., "e-prescription", "prior-auth")
  description?: string;  // Detailed description of document content/purpose
  // S3 Object Tags (searchable/filterable)
  project?: string;      // Project identifier (e.g., "fastpass", "sprkz")
  client?: string;       // Client identifier (e.g., "acme-pharma")
}

// DynamoDB PDF Metadata - Stored in pdf-metadata table
// This is the JSON object stored in the "metadata" field of DynamoDB records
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

// Valid metadata section names
const VALID_METADATA_SECTIONS = [
  'summary',
  'template',
  'stampz',
  'workflow',
  'erxStickers',
  'pdfInfo',
  'fieldAssignments'
] as const;

type MetadataSectionName = typeof VALID_METADATA_SECTIONS[number];

// Helper function to validate section names
function isValidMetadataSection(section: string): section is MetadataSectionName {
  return VALID_METADATA_SECTIONS.includes(section as MetadataSectionName);
}

// Template Interfaces

// Base interface with common audit fields
interface BaseTemplate {
  id: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ViewerConfig - PDF viewer configuration
interface ViewerConfig extends BaseTemplate {
  configName?: string;
  configDescription?: string;
  viewerSettings?: {
    showThumbnails?: boolean;
    showToolbar?: boolean;
    showPhotonERxButton?: boolean;
    showLearnButton?: boolean;
    showFillButton?: boolean;
    showFloatingZoom?: boolean;
    zoomPercent?: string | number;
    theme?: {
      primaryColor?: string;
      secondaryColor?: string;
      fontFamily?: string;
      logoUrl?: string;
    };
  };
}

// MessageTemplate - Actual message content
interface MessageTemplate extends BaseTemplate {
  name?: string;
  description?: string;
  channelType?: "sms" | "email" | "fax";
  messageText?: string;
  subject?: string;
}

// ChannelTemplate - Communication channel definition
interface ChannelTemplate extends BaseTemplate {
  name?: string;
  description?: string;
  type?: "sms" | "email" | "fax";
  roleId?: string;
  messageTemplateId?: string;  // Must exist in message-templates table
}

// JourneyTemplate - Pattern/blueprint for journey instances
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

// Journey - Actual journey instance (based on JourneyTemplate)
interface Journey extends BaseTemplate {
  name?: string;
  description?: string;
  channels?: Array<{
    roleId?: string;
    channelTemplateId?: string;
  }>;
}

// WebHook - Webhook configuration
interface WebHook extends BaseTemplate {
  name: string;
  description?: string;
  url: string;
  method: "GET" | "POST" | "PUT" | "PATCH";
  timeout?: number;
  authentication?: {
    type: "none" | "bearer" | "basic" | "apiKey";
    token?: string;
    username?: string;
    password?: string;
    apiKeyHeader?: string;
    apiKeyValue?: string;
  };
  defaultPayload?: {
    includeJourneyData?: boolean;
    includeFormData?: boolean;
    customFields?: Record<string, any>;
    attachments?: {
      includeCurrentPDF?: boolean;
      includeAuditDocument?: boolean;
    };
  };
}

// Organization - Organization data
interface Organization extends BaseTemplate {
  api_key: string;
  name: string;
  phone: string;
}

// Elysia Schema Definitions for OpenAPI documentation

// PDF Metadata Schema
const PDFMetadataSchema = t.Object({
  id: t.String(),
  filename: t.String(),
  size: t.Number(),
  uploadedAt: t.String(),
  s3Key: t.String(),
  thumbnailUrl: t.Optional(t.String({ description: 'Presigned URL for PDF thumbnail (first page, 300px wide)' })),
  label: t.Optional(t.String({ description: 'Document type classification (e.g., "e-prescription", "prior-auth", "patient-consent")' })),
  description: t.Optional(t.String({ description: 'Detailed description of document content/purpose' })),
  project: t.Optional(t.String({ description: 'Project identifier (e.g., "fastpass", "sprkz")' })),
  client: t.Optional(t.String({ description: 'Client identifier (e.g., "acme-pharma", "med-corp")' })),
});

const PDFMetadataUpdateSchema = t.Object({
  label: t.Optional(t.String({ description: 'Document type classification' })),
  description: t.Optional(t.String({ description: 'Detailed description of document content/purpose' })),
  project: t.Optional(t.String({ description: 'Project identifier' })),
  client: t.Optional(t.String({ description: 'Client identifier' })),
});

// DynamoDB PDF Metadata Schemas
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

// Section-specific schemas for partial updates
const MetadataSectionNameSchema = t.Union([
  t.Literal('summary'),
  t.Literal('template'),
  t.Literal('stampz'),
  t.Literal('workflow'),
  t.Literal('erxStickers'),
  t.Literal('pdfInfo'),
  t.Literal('fieldAssignments')
], { description: 'Valid metadata section names' });

const MetadataSectionValueSchema = t.Any({
  description: 'Section content - structure depends on section type'
});

const SectionUpdateResponseSchema = t.Object({
  section: t.String({ description: 'Section name that was updated' }),
  value: t.Any({ description: 'Updated section content' }),
  updatedAt: t.String({ description: 'ISO 8601 timestamp' })
}, { description: 'Response after updating a metadata section' });

const SectionDeleteResponseSchema = t.Object({
  message: t.String({ description: 'Success message' }),
  section: t.String({ description: 'Section name that was removed' }),
  updatedAt: t.String({ description: 'ISO 8601 timestamp' })
}, { description: 'Response after deleting a metadata section' });

const ViewerSettingsThemeSchema = t.Object({
  primaryColor: t.Optional(t.String()),
  secondaryColor: t.Optional(t.String()),
  fontFamily: t.Optional(t.String()),
  logoUrl: t.Optional(t.String()),
});

const ViewerSettingsSchema = t.Object({
  showThumbnails: t.Optional(t.Boolean()),
  showToolbar: t.Optional(t.Boolean()),
  showPhotonERxButton: t.Optional(t.Boolean()),
  showLearnButton: t.Optional(t.Boolean()),
  showFillButton: t.Optional(t.Boolean()),
  showFloatingZoom: t.Optional(t.Boolean()),
  zoomPercent: t.Optional(t.Union([t.String(), t.Number()])),
  theme: t.Optional(ViewerSettingsThemeSchema),
});

const ViewerConfigSchema = t.Object({
  id: t.String(),
  configName: t.Optional(t.String()),
  configDescription: t.Optional(t.String()),
  viewerSettings: t.Optional(ViewerSettingsSchema),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

const MessageTemplateSchema = t.Object({
  id: t.String(),
  name: t.Optional(t.String()),
  description: t.Optional(t.String()),
  channelType: t.Optional(t.Union([t.Literal('sms'), t.Literal('email'), t.Literal('fax')])),
  messageText: t.Optional(t.String()),
  subject: t.Optional(t.String()),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

const ChannelTemplateSchema = t.Object({
  id: t.String(),
  name: t.Optional(t.String()),
  description: t.Optional(t.String()),
  type: t.Optional(t.Union([t.Literal('sms'), t.Literal('email'), t.Literal('fax')])),
  roleId: t.Optional(t.String()),
  messageTemplateId: t.Optional(t.String()),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

const JourneyChannelSchema = t.Object({
  roleId: t.Optional(t.String()),
  channelTemplateId: t.Optional(t.String()),
});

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

// Journey Schema (same structure as JourneyTemplate)
const JourneySchema = t.Object({
  id: t.String(),
  name: t.Optional(t.String()),
  description: t.Optional(t.String()),
  channels: t.Optional(t.Array(JourneyChannelSchema)),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

// WebHook Schemas
const WebHookAuthenticationSchema = t.Object({
  type: t.Union([t.Literal('none'), t.Literal('bearer'), t.Literal('basic'), t.Literal('apiKey')]),
  token: t.Optional(t.String()),
  username: t.Optional(t.String()),
  password: t.Optional(t.String()),
  apiKeyHeader: t.Optional(t.String()),
  apiKeyValue: t.Optional(t.String()),
});

const WebHookAttachmentsSchema = t.Object({
  includeCurrentPDF: t.Optional(t.Boolean()),
  includeAuditDocument: t.Optional(t.Boolean()),
});

const WebHookDefaultPayloadSchema = t.Object({
  includeJourneyData: t.Optional(t.Boolean()),
  includeFormData: t.Optional(t.Boolean()),
  customFields: t.Optional(t.Record(t.String(), t.Any())),
  attachments: t.Optional(WebHookAttachmentsSchema),
});

const WebHookSchema = t.Object({
  id: t.String(),
  name: t.String(),
  description: t.Optional(t.String()),
  url: t.String(),
  method: t.Union([t.Literal('GET'), t.Literal('POST'), t.Literal('PUT'), t.Literal('PATCH')]),
  timeout: t.Optional(t.Number()),
  authentication: t.Optional(WebHookAuthenticationSchema),
  defaultPayload: t.Optional(WebHookDefaultPayloadSchema),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

// Organization Schema
const OrganizationSchema = t.Object({
  id: t.String(),
  api_key: t.String(),
  name: t.String(),
  phone: t.String(),
  createdBy: t.Optional(t.String()),
  updatedBy: t.Optional(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
});

// Input schemas (without id, createdAt, updatedAt - those are auto-generated)
const ViewerConfigInputSchema = t.Omit(ViewerConfigSchema, ['id', 'createdAt', 'updatedAt']);
const MessageTemplateInputSchema = t.Omit(MessageTemplateSchema, ['id', 'createdAt', 'updatedAt']);
const ChannelTemplateInputSchema = t.Omit(ChannelTemplateSchema, ['id', 'createdAt', 'updatedAt']);
const JourneyTemplateInputSchema = t.Omit(JourneyTemplateSchema, ['id', 'createdAt', 'updatedAt']);
const JourneyInputSchema = t.Omit(JourneySchema, ['id', 'createdAt', 'updatedAt']);
const WebHookInputSchema = t.Omit(WebHookSchema, ['id', 'createdAt', 'updatedAt']);
const OrganizationInputSchema = t.Omit(OrganizationSchema, ['id', 'createdAt', 'updatedAt']);

const pdfStore = new Map<string, PDFMetadata>();

// Generate thumbnail for a PDF (updated API)
async function generateThumbnail(pdfBuffer: Buffer, id: string): Promise<string | undefined> {
  try {
    console.log(`🖼️  Generating thumbnail for ${id}...`);

    // Convert first page of PDF to image using pdf-to-img library
    const document = await pdf(pdfBuffer, { scale: 2.0 });

    // Get the first page (pdf() returns an async iterable)
    let firstPageBuffer: Buffer | null = null;
    for await (const page of document) {
      firstPageBuffer = page;
      break; // Only get the first page
    }

    if (!firstPageBuffer) {
      throw new Error("Could not extract first page from PDF");
    }

    // Resize to thumbnail size (300px wide, maintain aspect ratio)
    const thumbnailBuffer = await sharp(firstPageBuffer)
      .resize(300, null, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    // Upload thumbnail to S3
    const thumbnailKey = `thumbnails/${id}.jpg`;
    const uploadCommand = new PutObjectCommand({
      Bucket: S3_BUCKET_NAME,
      Key: thumbnailKey,
      Body: thumbnailBuffer,
      ContentType: "image/jpeg",
    });

    await s3Client.send(uploadCommand);
    console.log(`✅ Thumbnail generated: ${thumbnailKey}`);

    // Generate presigned URL (valid for 7 days)
    const thumbnailUrl = await getSignedUrl(
      s3Client,
      new GetObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: thumbnailKey,
      }),
      { expiresIn: 604800 } // 7 days
    );

    return thumbnailUrl;
  } catch (error) {
    console.error(`❌ Error generating thumbnail for ${id}:`, error);
    Sentry.captureException(error, {
      tags: { operation: "generateThumbnail" },
      extra: { pdfId: id },
      level: "warning",
    });
    return undefined;
  }
}

// Initialize PDF store from S3 on startup
async function initializePDFStore() {
  console.log("📦 Initializing PDF store from S3...");

  try {
    const listCommand = new ListObjectsV2Command({
      Bucket: S3_BUCKET_NAME,
      Prefix: "pdfs/",
    });

    const response = await s3Client.send(listCommand);

    if (!response.Contents || response.Contents.length === 0) {
      console.log("📭 No existing PDFs found in S3");
      return;
    }

    let loadedCount = 0;

    for (const object of response.Contents) {
      if (!object.Key || !object.Key.endsWith('.pdf')) continue;

      try {
        // Extract ID from S3 key (format: pdfs/pdf_<uuid>.pdf)
        const id = object.Key.replace('pdfs/', '').replace('.pdf', '');

        // Get object metadata to retrieve original filename, label, description
        const headCommand = new HeadObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: object.Key,
        });

        const headResponse = await s3Client.send(headCommand);

        // Get object tags for project and client
        let project: string | undefined;
        let client: string | undefined;
        try {
          const getTagsCommand = new GetObjectTaggingCommand({
            Bucket: S3_BUCKET_NAME,
            Key: object.Key,
          });
          const tagsResponse = await s3Client.send(getTagsCommand);
          const tags = tagsResponse.TagSet || [];
          project = tags.find(tag => tag.Key === 'project')?.Value;
          client = tags.find(tag => tag.Key === 'client')?.Value;
        } catch (error) {
          // No tags, that's okay
        }

        // Check if thumbnail exists and generate presigned URL
        let thumbnailUrl: string | undefined;
        const thumbnailKey = `thumbnails/${id}.jpg`;
        try {
          await s3Client.send(new HeadObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: thumbnailKey,
          }));

          // Thumbnail exists, generate presigned URL
          thumbnailUrl = await getSignedUrl(
            s3Client,
            new GetObjectCommand({
              Bucket: S3_BUCKET_NAME,
              Key: thumbnailKey,
            }),
            { expiresIn: 604800 } // 7 days
          );
        } catch (error) {
          // Thumbnail doesn't exist, that's okay
        }

        // Reconstruct metadata from S3 object
        const metadata: PDFMetadata = {
          id,
          filename: headResponse.Metadata?.filename || object.Key.split('/').pop() || 'unknown.pdf',
          size: object.Size || 0,
          uploadedAt: object.LastModified?.toISOString() || new Date().toISOString(),
          s3Key: object.Key,
          thumbnailUrl,
          label: headResponse.Metadata?.label,
          description: headResponse.Metadata?.description,
          project,
          client,
        };

        pdfStore.set(id, metadata);
        loadedCount++;
      } catch (error) {
        console.error(`⚠️  Failed to load metadata for ${object.Key}:`, error);
      }
    }

    console.log(`✅ Loaded ${loadedCount} PDF(s) from S3`);
  } catch (error) {
    console.error("❌ Error initializing PDF store from S3:", error);
    Sentry.captureException(error, {
      tags: { operation: "initializePDFStore" },
      level: "warning", // Non-critical - app can still function
    });
  }
}

// Initialize the store before starting the server
await initializePDFStore();

const app = new Elysia()
  .use(cors({
    origin: [
      "https://sourdough.ui.dev.sprkzdoc.com",
      "http://localhost:5173",
      /\.sprkzdoc\.com$/
    ],
    credentials: true
  }))
  .use(openapi({
    documentation: {
      info: {
        title: "Sourdough-API",
        version: VERSION,
        description: "API that will support PDF documents uploaded to S3, list those documents, delete theme, and manage versioning."
      },
      tags: [
        { name: "System", description: "System health and information" },
        { name: "Example", description: "Example endpoints" },
        { name: "PDF Management", description: "PDF document storage and management operations" },
        { name: "Metadata", description: "PDF metadata storage and retrieval operations" },
        { name: "Journey Templates", description: "Journey template management" },
        { name: "Channel Templates", description: "Communication channel template management" },
        { name: "Message Templates", description: "Message template management" },
        { name: "Viewer Configs", description: "PDF viewer configuration management" },
        { name: "Journeys", description: "Journey instance management" },
        { name: "WebHooks", description: "WebHook configuration and management" },
        { name: "Organizations", description: "Organization data management" }
      ]
    }
  }))

  // Landing page
  .get("/", ({ request }) => {
    const host = request.headers.get('host') || 'localhost:3000';
    const protocol = request.headers.get('x-forwarded-proto') || 'http';
    const baseUrl = `${protocol}://${host}`;

    return new Response(`
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sourdough-API</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
        }
        .container {
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
            max-width: 600px;
            width: 100%;
            padding: 40px;
        }
        h1 {
            color: #667eea;
            font-size: 2rem;
            margin-bottom: 8px;
        }
        .version {
            background: #667eea;
            color: white;
            padding: 4px 12px;
            border-radius: 6px;
            font-size: 0.875rem;
            display: inline-block;
            margin-left: 8px;
        }
        p { color: #666; margin-bottom: 24px; }
        .links {
            display: grid;
            gap: 12px;
            margin-top: 24px;
        }
        .link-button {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 16px 20px;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            text-decoration: none;
            border-radius: 8px;
            font-weight: 600;
            transition: transform 0.2s;
        }
        .link-button:hover {
            transform: translateY(-2px);
            box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
        }
        .footer {
            margin-top: 32px;
            padding-top: 24px;
            border-top: 1px solid #e0e0e0;
            text-align: center;
            color: #999;
            font-size: 0.875rem;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🚀 Sourdough-API <span class="version">v${VERSION}</span></h1>
        <p>API that will support PDF documents uploaded to S3, list those documents, delete theme, and manage versioning.</p>

        <div class="links">
            <a href="${baseUrl}/openapi" class="link-button">
                <span>📖 API Documentation (Scalar UI)</span>
                <span>→</span>
            </a>
            <a href="https://sourdough.ui.dev.sprkzdoc.com" class="link-button">
                <span>🧪 UI Test Bed</span>
                <span>→</span>
            </a>
            <a href="${baseUrl}/health" class="link-button">
                <span>❤️ Health Check</span>
                <span>→</span>
            </a>
        </div>

        <div class="footer">
            <p>Built with Bun + ElysiaJS</p>
        </div>
    </div>
</body>
</html>
    `, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  }, {
    detail: {
      tags: ['System'],
      summary: 'API landing page',
      description: 'Returns an HTML landing page'
    }
  })

  // Health check endpoint
  .get("/health", () => {
    return {
      status: "healthy",
      version: VERSION,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['System'],
      summary: 'Health check',
      description: 'Check API health and version'
    }
  })

  // Example GET endpoint
  .get("/api/hello", ({ query }) => {
    const name = query.name || "World";
    return {
      message: `Hello, ${name}!`,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['Example'],
      summary: 'Hello endpoint',
      description: 'Returns a greeting message'
    }
  })

  // Example POST endpoint
  .post("/api/echo", ({ body }) => {
    return {
      received: body,
      timestamp: new Date().toISOString()
    };
  }, {
    detail: {
      tags: ['Example'],
      summary: 'Echo endpoint',
      description: 'Echoes back the request body'
    }
  })

  // PDF Management Endpoints

  // Upload PDF
  .post("/api/pdfs", async ({ body, set }) => {
    try {
      const formData = body as any;
      const file = formData.file;

      if (!file) {
        set.status = 400;
        return { error: "No file provided" };
      }

      // Validate file type
      if (!file.type || file.type !== "application/pdf") {
        set.status = 400;
        return { error: "Invalid file type. Only PDF files are allowed" };
      }

      // Extract optional metadata fields from form data
      const label = formData.label;
      const description = formData.description;
      const project = formData.project;
      const client = formData.client;

      // Generate unique ID and S3 key
      const id = `pdf_${randomUUID()}`;
      const s3Key = `pdfs/${id}.pdf`;

      // Read file buffer
      const buffer = await file.arrayBuffer();
      const fileBuffer = Buffer.from(buffer);

      // Build S3 metadata object (user-defined metadata for label and description)
      const s3Metadata: Record<string, string> = {
        filename: file.name || "unknown.pdf",
      };
      if (label) s3Metadata.label = label;
      if (description) s3Metadata.description = description;

      // Upload to S3 with filename and optional label/description in metadata
      const uploadCommand = new PutObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: s3Key,
        Body: fileBuffer,
        ContentType: "application/pdf",
        Metadata: s3Metadata,
      });

      await s3Client.send(uploadCommand);

      // Add S3 tags for project and client (if provided)
      if (project || client) {
        const tags: Array<{ Key: string; Value: string }> = [];
        if (project) tags.push({ Key: "project", Value: project });
        if (client) tags.push({ Key: "client", Value: client });

        const taggingCommand = new PutObjectTaggingCommand({
          Bucket: S3_BUCKET_NAME,
          Key: s3Key,
          Tagging: {
            TagSet: tags,
          },
        });

        await s3Client.send(taggingCommand);
      }

      // Generate thumbnail
      const thumbnailUrl = await generateThumbnail(fileBuffer, id);

      // Store metadata
      const metadata: PDFMetadata = {
        id,
        filename: file.name || "unknown.pdf",
        size: file.size || fileBuffer.length,
        uploadedAt: new Date().toISOString(),
        s3Key,
        thumbnailUrl,
        label,
        description,
        project,
        client,
      };

      pdfStore.set(id, metadata);

      set.status = 201;
      return {
        ...metadata,
        message: "PDF uploaded successfully",
      };
    } catch (error) {
      console.error("Error uploading PDF:", error);
      Sentry.captureException(error, {
        tags: { operation: "uploadPDF", endpoint: "/api/pdfs" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to upload PDF to S3" };
    }
  }, {
    response: {
      201: t.Intersect([
        PDFMetadataSchema,
        t.Object({ message: t.String() })
      ]),
    },
    detail: {
      tags: ['PDF Management'],
      summary: 'Upload a PDF',
      description: 'Uploads a PDF document to S3 with optional metadata (label, description) and tags (project, client). Automatically generates a thumbnail (300px wide) of the first page. Form fields: file (required), label (optional), description (optional), project (optional), client (optional)'
    }
  })

  // List all PDFs
  .get("/api/pdfs", async () => {
    const pdfs = Array.from(pdfStore.values());

    // Generate fresh thumbnail URLs for each PDF
    const pdfsWithFreshUrls = await Promise.all(
      pdfs.map(async (pdf) => {
        if (!pdf.id) return pdf;

        // Check if thumbnail exists and generate fresh presigned URL
        const thumbnailKey = `thumbnails/${pdf.id}.jpg`;
        try {
          await s3Client.send(new HeadObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: thumbnailKey,
          }));

          // Generate fresh presigned URL (valid for 7 days)
          const thumbnailUrl = await getSignedUrl(
            s3Client,
            new GetObjectCommand({
              Bucket: S3_BUCKET_NAME,
              Key: thumbnailKey,
            }),
            { expiresIn: 604800 }
          );

          return { ...pdf, thumbnailUrl };
        } catch (error) {
          // Thumbnail doesn't exist
          return pdf;
        }
      })
    );

    return {
      pdfs: pdfsWithFreshUrls,
      count: pdfsWithFreshUrls.length,
    };
  }, {
    response: {
      200: t.Object({
        pdfs: t.Array(PDFMetadataSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['PDF Management'],
      summary: 'List all PDFs',
      description: 'Retrieves a list of all PDF documents stored in S3 with their metadata and thumbnail URLs'
    }
  })

  // Get PDF details
  .get("/api/pdfs/:id", async ({ params, set }) => {
    const { id } = params;
    const metadata = pdfStore.get(id);

    if (!metadata) {
      set.status = 404;
      return { error: "PDF not found" };
    }

    try {
      // Get S3 metadata (label, description)
      const headCommand = new HeadObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: metadata.s3Key,
      });
      const headResponse = await s3Client.send(headCommand);

      // Get S3 tags (project, client)
      let project: string | undefined;
      let client: string | undefined;
      try {
        const getTagsCommand = new GetObjectTaggingCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
        });
        const tagsResponse = await s3Client.send(getTagsCommand);
        const tags = tagsResponse.TagSet || [];
        project = tags.find(tag => tag.Key === 'project')?.Value;
        client = tags.find(tag => tag.Key === 'client')?.Value;
      } catch (error) {
        // No tags, that's okay
      }

      // Generate fresh thumbnail URL if thumbnail exists
      let thumbnailUrl: string | undefined;
      const thumbnailKey = `thumbnails/${id}.jpg`;
      try {
        await s3Client.send(new HeadObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: thumbnailKey,
        }));

        // Generate fresh presigned URL (valid for 7 days)
        thumbnailUrl = await getSignedUrl(
          s3Client,
          new GetObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: thumbnailKey,
          }),
          { expiresIn: 604800 }
        );
      } catch (error) {
        // Thumbnail doesn't exist, that's okay
      }

      // Generate presigned URL for download (valid for 1 hour)
      const downloadUrl = await getSignedUrl(
        s3Client,
        new GetObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
        }),
        { expiresIn: 3600 } // 1 hour
      );

      // Merge metadata from S3 and in-memory store
      const enrichedMetadata: PDFMetadata = {
        ...metadata,
        thumbnailUrl,
        label: headResponse.Metadata?.label,
        description: headResponse.Metadata?.description,
        project,
        client,
      };

      return {
        ...enrichedMetadata,
        downloadUrl,
      };
    } catch (error) {
      console.error("Error getting PDF details:", error);
      Sentry.captureException(error, {
        tags: { operation: "getPDFDetails", endpoint: "/api/pdfs/:id" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get PDF details" };
    }
  }, {
    response: {
      200: t.Intersect([
        PDFMetadataSchema,
        t.Object({ downloadUrl: t.String() })
      ]),
    },
    detail: {
      tags: ['PDF Management'],
      summary: 'Get PDF details',
      description: 'Retrieves details about a specific PDF document including metadata, tags, thumbnail URL (presigned, valid 7 days), and a presigned download URL'
    }
  })

  // Update PDF metadata and tags
  .patch("/api/pdfs/:id", async ({ params, body, set }) => {
    const { id } = params;
    const metadata = pdfStore.get(id);

    if (!metadata) {
      set.status = 404;
      return { error: "PDF not found" };
    }

    try {
      const updateData = body as Partial<PDFMetadata>;
      const { label, description, project, client } = updateData;

      // Update S3 metadata if label or description is provided
      if (label !== undefined || description !== undefined) {
        // Get current S3 metadata
        const headCommand = new HeadObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
        });
        const headResponse = await s3Client.send(headCommand);

        // Build updated metadata
        const updatedS3Metadata: Record<string, string> = {
          ...headResponse.Metadata,
          filename: metadata.filename,
        };
        if (label !== undefined) updatedS3Metadata.label = label;
        if (description !== undefined) updatedS3Metadata.description = description;

        // S3 doesn't support updating metadata directly, must copy object to itself
        const getCommand = new GetObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
        });
        const getResponse = await s3Client.send(getCommand);
        const body = await getResponse.Body?.transformToByteArray();

        const copyCommand = new PutObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
          Body: body,
          ContentType: "application/pdf",
          Metadata: updatedS3Metadata,
        });
        await s3Client.send(copyCommand);
      }

      // Update S3 tags if project or client is provided
      if (project !== undefined || client !== undefined) {
        // Get current tags
        let currentTags: Array<{ Key: string; Value: string }> = [];
        try {
          const getTagsCommand = new GetObjectTaggingCommand({
            Bucket: S3_BUCKET_NAME,
            Key: metadata.s3Key,
          });
          const tagsResponse = await s3Client.send(getTagsCommand);
          currentTags = tagsResponse.TagSet || [];
        } catch (error) {
          // No existing tags, that's okay
        }

        // Update tags
        const updatedTags = [...currentTags.filter(tag => tag.Key !== 'project' && tag.Key !== 'client')];
        if (project) updatedTags.push({ Key: "project", Value: project });
        if (client) updatedTags.push({ Key: "client", Value: client });

        const putTagsCommand = new PutObjectTaggingCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
          Tagging: {
            TagSet: updatedTags,
          },
        });
        await s3Client.send(putTagsCommand);
      }

      // Update in-memory store
      const updatedMetadata: PDFMetadata = {
        ...metadata,
        label: label !== undefined ? label : metadata.label,
        description: description !== undefined ? description : metadata.description,
        project: project !== undefined ? project : metadata.project,
        client: client !== undefined ? client : metadata.client,
      };

      pdfStore.set(id, updatedMetadata);

      return {
        ...updatedMetadata,
        message: "PDF metadata updated successfully",
      };
    } catch (error) {
      console.error("Error updating PDF metadata:", error);
      Sentry.captureException(error, {
        tags: { operation: "updatePDFMetadata", endpoint: "/api/pdfs/:id" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update PDF metadata" };
    }
  }, {
    body: PDFMetadataUpdateSchema,
    response: {
      200: t.Intersect([
        PDFMetadataSchema,
        t.Object({ message: t.String() })
      ]),
    },
    detail: {
      tags: ['PDF Management'],
      summary: 'Update PDF metadata and tags',
      description: 'Updates the label, description, project, and/or client metadata for a PDF document. All fields are optional - only provided fields will be updated.'
    }
  })

  // Delete PDF
  .delete("/api/pdfs/:id", async ({ params, set }) => {
    const { id } = params;
    const metadata = pdfStore.get(id);

    if (!metadata) {
      set.status = 404;
      return { error: "PDF not found" };
    }

    try {
      // Delete from S3
      const deleteCommand = new DeleteObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: metadata.s3Key,
      });

      await s3Client.send(deleteCommand);

      // Remove from store
      pdfStore.delete(id);

      return {
        message: "PDF deleted successfully",
        id,
      };
    } catch (error) {
      console.error("Error deleting PDF:", error);
      Sentry.captureException(error, {
        tags: { operation: "deletePDF", endpoint: "/api/pdfs/:id" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete PDF from S3" };
    }
  }, {
    detail: {
      tags: ['PDF Management'],
      summary: 'Delete a PDF',
      description: 'Deletes a PDF document from S3'
    }
  })

  // Get PDF content (binary)
  .get("/api/pdfs/:id/content", async ({ params, set }) => {
    const { id } = params;
    const metadata = pdfStore.get(id);

    if (!metadata) {
      set.status = 404;
      return { error: "PDF not found" };
    }

    try {
      // Retrieve PDF from S3
      const getCommand = new GetObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: metadata.s3Key,
      });

      const response = await s3Client.send(getCommand);

      // Convert stream to bytes
      const pdfBytes = await response.Body?.transformToByteArray();

      if (!pdfBytes) {
        set.status = 500;
        return { error: "Failed to read PDF content from S3" };
      }

      // Return PDF with correct content type
      return new Response(pdfBytes, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${metadata.filename}"`,
          "Content-Length": pdfBytes.length.toString(),
        },
      });
    } catch (error) {
      console.error("Error retrieving PDF content:", error);
      Sentry.captureException(error, {
        tags: { operation: "getPDFContent", endpoint: "/api/pdfs/:id/content" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to retrieve PDF content from S3" };
    }
  }, {
    detail: {
      tags: ['PDF Management'],
      summary: 'Get PDF content',
      description: 'Retrieves the PDF document binary content from S3 with application/pdf content type'
    }
  })

  // Regenerate thumbnails for all PDFs
  .post("/api/pdfs/regenerate-thumbnails", async ({ set }) => {
    try {
      console.log("🖼️  Starting thumbnail regeneration for all PDFs...");

      const pdfs = Array.from(pdfStore.values());
      let successCount = 0;
      let failCount = 0;
      const results = [];

      for (const metadata of pdfs) {
        try {
          // Download PDF
          const getCommand = new GetObjectCommand({
            Bucket: S3_BUCKET_NAME,
            Key: metadata.s3Key,
          });

          const response = await s3Client.send(getCommand);
          const pdfBuffer = Buffer.from(await response.Body?.transformToByteArray());

          // Generate thumbnail
          const thumbnailUrl = await generateThumbnail(pdfBuffer, metadata.id);

          if (thumbnailUrl) {
            // Update in-memory store
            metadata.thumbnailUrl = thumbnailUrl;
            pdfStore.set(metadata.id, metadata);
            successCount++;
            results.push({ id: metadata.id, status: "success", thumbnailUrl });
          } else {
            failCount++;
            results.push({ id: metadata.id, status: "failed", error: "Thumbnail generation failed" });
          }
        } catch (error) {
          console.error(`Error processing ${metadata.id}:`, error);
          failCount++;
          results.push({ id: metadata.id, status: "failed", error: error.message });
        }
      }

      return {
        message: "Thumbnail regeneration complete",
        total: pdfs.length,
        success: successCount,
        failed: failCount,
        results,
      };
    } catch (error) {
      console.error("Error regenerating thumbnails:", error);
      Sentry.captureException(error, {
        tags: { operation: "regenerateThumbnails", endpoint: "/api/pdfs/regenerate-thumbnails" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to regenerate thumbnails" };
    }
  }, {
    detail: {
      tags: ['PDF Management'],
      summary: 'Regenerate all thumbnails',
      description: 'Regenerates thumbnails for all PDFs in the system (admin endpoint)'
    }
  })

  // Metadata Management Endpoints

  // Create or update metadata for a PDF
  .post("/api/pdfs/:id/metadata", async ({ params, body, set }) => {
    const { id } = params;

    try {
      // Validate that the body contains metadata
      if (!body || typeof body !== 'object') {
        set.status = 400;
        return { error: "Invalid metadata. Must be a JSON object" };
      }

      const now = new Date().toISOString();

      // Check if metadata already exists
      const existingMetadata = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      const metadataRecord = {
        s3Key: id,
        metadata: body,
        createdAt: existingMetadata.Item?.createdAt || now,
        updatedAt: now,
      };

      // Upsert metadata to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Item: metadataRecord,
        })
      );

      set.status = existingMetadata.Item ? 200 : 201;
      return {
        message: existingMetadata.Item ? "Metadata updated successfully" : "Metadata created successfully",
        ...metadataRecord,
      };
    } catch (error) {
      console.error("Error saving metadata:", error);
      Sentry.captureException(error, {
        tags: { operation: "saveMetadata", endpoint: "/api/pdfs/:id/metadata" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to save metadata to DynamoDB" };
    }
  }, {
    body: DynamoDBPDFMetadataContentSchema,
    response: {
      200: DynamoDBPDFMetadataRecordSchema,
      201: DynamoDBPDFMetadataRecordSchema,
      400: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Create or update PDF metadata',
      description: 'Associates JSON metadata with a PDF document using its S3 key/ID. Creates new metadata or updates existing metadata. All fields are optional and will be finalized later.'
    }
  })

  // Get metadata for a PDF
  .get("/api/pdfs/:id/metadata", async ({ params, set }) => {
    const { id } = params;

    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Metadata not found for this PDF" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error retrieving metadata:", error);
      Sentry.captureException(error, {
        tags: { operation: "getMetadata", endpoint: "/api/pdfs/:id/metadata" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to retrieve metadata from DynamoDB" };
    }
  }, {
    response: {
      200: DynamoDBPDFMetadataRecordSchema,
      404: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Get PDF metadata',
      description: 'Retrieves the JSON metadata associated with a PDF document by its S3 key/ID'
    }
  })

  // Delete metadata for a PDF
  .delete("/api/pdfs/:id/metadata", async ({ params, set }) => {
    const { id } = params;

    try {
      // Check if metadata exists
      const existingMetadata = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      if (!existingMetadata.Item) {
        set.status = 404;
        return { error: "Metadata not found for this PDF" };
      }

      // Delete from DynamoDB
      await docClient.send(
        new DeleteCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      return {
        message: "Metadata deleted successfully",
        s3Key: id,
      };
    } catch (error) {
      console.error("Error deleting metadata:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteMetadata", endpoint: "/api/pdfs/:id/metadata" },
        extra: { pdfId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete metadata from DynamoDB" };
    }
  }, {
    response: {
      200: t.Object({
        message: t.String(),
        s3Key: t.String()
      }),
      404: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Delete PDF metadata',
      description: 'Removes the JSON metadata associated with a PDF document'
    }
  })

  // List all metadata entries
  .get("/api/metadata", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: DYNAMODB_TABLE_NAME,
        })
      );

      return {
        metadata: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing metadata:", error);
      Sentry.captureException(error, {
        tags: { operation: "listMetadata", endpoint: "/api/metadata" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list metadata from DynamoDB" };
    }
  }, {
    response: {
      200: t.Object({
        metadata: t.Array(DynamoDBPDFMetadataRecordSchema),
        count: t.Number()
      }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'List all metadata',
      description: 'Retrieves all PDF metadata entries stored in DynamoDB'
    }
  })

  // ========================================
  // Metadata Section Endpoints
  // ========================================

  // Get specific metadata section
  .get("/api/pdfs/:id/metadata/:section", async ({ params, set }) => {
    const { id, section } = params;

    try {
      // Validate section name
      if (!isValidMetadataSection(section)) {
        set.status = 400;
        return {
          error: `Invalid section name. Must be one of: ${VALID_METADATA_SECTIONS.join(', ')}`
        };
      }

      // Get metadata record
      const result = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: `Metadata not found for PDF: ${id}` };
      }

      // Return the specific section (or null if not set)
      const sectionValue = result.Item.metadata?.[section] ?? null;
      return sectionValue;
    } catch (error) {
      console.error("Error retrieving metadata section:", error);
      Sentry.captureException(error, {
        tags: { operation: "getMetadataSection", endpoint: "/api/pdfs/:id/metadata/:section" },
        extra: { pdfId: params.id, section: params.section },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to retrieve metadata section from DynamoDB" };
    }
  }, {
    params: t.Object({
      id: t.String({ description: 'PDF ID (S3 key)' }),
      section: t.Union([
        t.Literal('summary', { description: 'Summary information about the PDF' }),
        t.Literal('template', { description: 'Template-related data and configuration' }),
        t.Literal('stampz', { description: 'Stamp/annotation data applied to the PDF' }),
        t.Literal('workflow', { description: 'Workflow state and progression data' }),
        t.Literal('erxStickers', { description: 'Electronic prescription stickers and markers' }),
        t.Literal('pdfInfo', { description: 'PDF document information and properties' }),
        t.Literal('fieldAssignments', { description: 'Field mapping and assignment data' })
      ], { description: 'Metadata section name' })
    }),
    response: {
      200: t.Union([MetadataSectionValueSchema, t.Null()]),
      400: t.Object({ error: t.String() }),
      404: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Get specific metadata section',
      description: 'Retrieves a single section of PDF metadata. Returns the section content or null if not set.'
    }
  })

  // Replace entire metadata section (PUT)
  .put("/api/pdfs/:id/metadata/:section", async ({ params, body, set }) => {
    const { id, section } = params;

    try {
      // Validate section name
      if (!isValidMetadataSection(section)) {
        set.status = 400;
        return {
          error: `Invalid section name. Must be one of: ${VALID_METADATA_SECTIONS.join(', ')}`
        };
      }

      // Validate body is an object
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        set.status = 400;
        return { error: "Section value must be a JSON object" };
      }

      const now = new Date().toISOString();

      // Get existing metadata record (or create new one)
      const existingResult = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      const isNew = !existingResult.Item;
      const metadata = existingResult.Item?.metadata || {};

      // Replace the entire section
      metadata[section] = body;

      const metadataRecord = {
        s3Key: id,
        metadata,
        createdAt: existingResult.Item?.createdAt || now,
        updatedAt: now,
      };

      // Save to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Item: metadataRecord,
        })
      );

      set.status = isNew ? 201 : 200;
      return {
        section,
        value: body,
        updatedAt: now,
      };
    } catch (error) {
      console.error("Error updating metadata section:", error);
      Sentry.captureException(error, {
        tags: { operation: "putMetadataSection", endpoint: "/api/pdfs/:id/metadata/:section" },
        extra: { pdfId: params.id, section: params.section },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update metadata section in DynamoDB" };
    }
  }, {
    params: t.Object({
      id: t.String({ description: 'PDF ID (S3 key)' }),
      section: t.Union([
        t.Literal('summary', { description: 'Summary information about the PDF' }),
        t.Literal('template', { description: 'Template-related data and configuration' }),
        t.Literal('stampz', { description: 'Stamp/annotation data applied to the PDF' }),
        t.Literal('workflow', { description: 'Workflow state and progression data' }),
        t.Literal('erxStickers', { description: 'Electronic prescription stickers and markers' }),
        t.Literal('pdfInfo', { description: 'PDF document information and properties' }),
        t.Literal('fieldAssignments', { description: 'Field mapping and assignment data' })
      ], { description: 'Metadata section name' })
    }),
    body: MetadataSectionValueSchema,
    response: {
      200: SectionUpdateResponseSchema,
      201: SectionUpdateResponseSchema,
      400: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Replace metadata section',
      description: 'Completely replaces a metadata section with new content. Creates metadata record if it does not exist.'
    }
  })

  // Merge updates into metadata section (PATCH)
  .patch("/api/pdfs/:id/metadata/:section", async ({ params, body, set }) => {
    const { id, section } = params;

    try {
      // Validate section name
      if (!isValidMetadataSection(section)) {
        set.status = 400;
        return {
          error: `Invalid section name. Must be one of: ${VALID_METADATA_SECTIONS.join(', ')}`
        };
      }

      // Validate body is an object
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        set.status = 400;
        return { error: "Section value must be a JSON object" };
      }

      const now = new Date().toISOString();

      // Get existing metadata record
      const existingResult = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      const isNew = !existingResult.Item;
      const metadata = existingResult.Item?.metadata || {};
      const existingSection = metadata[section] || {};

      // Shallow merge: merge body into existing section
      const mergedSection = { ...existingSection, ...body };
      metadata[section] = mergedSection;

      const metadataRecord = {
        s3Key: id,
        metadata,
        createdAt: existingResult.Item?.createdAt || now,
        updatedAt: now,
      };

      // Save to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Item: metadataRecord,
        })
      );

      set.status = isNew ? 201 : 200;
      return {
        section,
        value: mergedSection,
        updatedAt: now,
      };
    } catch (error) {
      console.error("Error merging metadata section:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchMetadataSection", endpoint: "/api/pdfs/:id/metadata/:section" },
        extra: { pdfId: params.id, section: params.section },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to merge metadata section in DynamoDB" };
    }
  }, {
    params: t.Object({
      id: t.String({ description: 'PDF ID (S3 key)' }),
      section: t.Union([
        t.Literal('summary', { description: 'Summary information about the PDF' }),
        t.Literal('template', { description: 'Template-related data and configuration' }),
        t.Literal('stampz', { description: 'Stamp/annotation data applied to the PDF' }),
        t.Literal('workflow', { description: 'Workflow state and progression data' }),
        t.Literal('erxStickers', { description: 'Electronic prescription stickers and markers' }),
        t.Literal('pdfInfo', { description: 'PDF document information and properties' }),
        t.Literal('fieldAssignments', { description: 'Field mapping and assignment data' })
      ], { description: 'Metadata section name' })
    }),
    body: MetadataSectionValueSchema,
    response: {
      200: SectionUpdateResponseSchema,
      201: SectionUpdateResponseSchema,
      400: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Merge into metadata section',
      description: 'Merges updates into a metadata section (shallow merge). Preserves existing fields not included in the update. Creates metadata record if it does not exist.'
    }
  })

  // Delete metadata section
  .delete("/api/pdfs/:id/metadata/:section", async ({ params, set }) => {
    const { id, section } = params;

    try {
      // Validate section name
      if (!isValidMetadataSection(section)) {
        set.status = 400;
        return {
          error: `Invalid section name. Must be one of: ${VALID_METADATA_SECTIONS.join(', ')}`
        };
      }

      const now = new Date().toISOString();

      // Get existing metadata record
      const existingResult = await docClient.send(
        new GetCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Key: { s3Key: id },
        })
      );

      if (!existingResult.Item) {
        set.status = 404;
        return { error: `Metadata not found for PDF: ${id}` };
      }

      const metadata = existingResult.Item.metadata || {};

      // Check if section exists
      if (!(section in metadata) || metadata[section] === undefined) {
        set.status = 404;
        return { error: `Section '${section}' not found in metadata` };
      }

      // Remove the section
      delete metadata[section];

      const metadataRecord = {
        s3Key: id,
        metadata,
        createdAt: existingResult.Item.createdAt,
        updatedAt: now,
      };

      // Save to DynamoDB
      await docClient.send(
        new PutCommand({
          TableName: DYNAMODB_TABLE_NAME,
          Item: metadataRecord,
        })
      );

      return {
        message: `Section '${section}' removed successfully`,
        section,
        updatedAt: now,
      };
    } catch (error) {
      console.error("Error deleting metadata section:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteMetadataSection", endpoint: "/api/pdfs/:id/metadata/:section" },
        extra: { pdfId: params.id, section: params.section },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete metadata section from DynamoDB" };
    }
  }, {
    params: t.Object({
      id: t.String({ description: 'PDF ID (S3 key)' }),
      section: t.Union([
        t.Literal('summary', { description: 'Summary information about the PDF' }),
        t.Literal('template', { description: 'Template-related data and configuration' }),
        t.Literal('stampz', { description: 'Stamp/annotation data applied to the PDF' }),
        t.Literal('workflow', { description: 'Workflow state and progression data' }),
        t.Literal('erxStickers', { description: 'Electronic prescription stickers and markers' }),
        t.Literal('pdfInfo', { description: 'PDF document information and properties' }),
        t.Literal('fieldAssignments', { description: 'Field mapping and assignment data' })
      ], { description: 'Metadata section name' })
    }),
    response: {
      200: SectionDeleteResponseSchema,
      400: t.Object({ error: t.String() }),
      404: t.Object({ error: t.String() }),
      500: t.Object({ error: t.String() })
    },
    detail: {
      tags: ['Metadata'],
      summary: 'Delete metadata section',
      description: 'Removes a metadata section from the PDF metadata. Other sections remain unchanged.'
    }
  })

  // ========================================
  // MessageTemplate API
  // ========================================

  // Create MessageTemplate
  .post("/api/messages", async ({ body, set }) => {
    try {
      const id = `message_${randomUUID()}`;
      const now = new Date().toISOString();

      const messageTemplate: MessageTemplate = {
        id,
        ...(body as Partial<MessageTemplate>),
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Item: messageTemplate,
        })
      );

      set.status = 201;
      return messageTemplate;
    } catch (error) {
      console.error("Error creating message template:", error);
      Sentry.captureException(error, {
        tags: { operation: "createMessageTemplate", endpoint: "/api/messages" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create message template" };
    }
  }, {
    body: MessageTemplateInputSchema,
    response: {
      201: MessageTemplateSchema,
    },
    detail: {
      tags: ['Message Templates'],
      summary: 'Create a message template',
      description: 'Creates a new message template in DynamoDB'
    }
  })

  // List all MessageTemplates
  .get("/api/messages", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
        })
      );

      return {
        messages: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing message templates:", error);
      Sentry.captureException(error, {
        tags: { operation: "listMessageTemplates", endpoint: "/api/messages" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list message templates" };
    }
  }, {
    response: {
      200: t.Object({
        messages: t.Array(MessageTemplateSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Message Templates'],
      summary: 'List all message templates',
      description: 'Retrieves all message templates from DynamoDB'
    }
  })

  // Get MessageTemplate by ID
  .get("/api/messages/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Message template not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting message template:", error);
      Sentry.captureException(error, {
        tags: { operation: "getMessageTemplate", endpoint: "/api/messages/:id" },
        extra: { messageId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get message template" };
    }
  }, {
    response: {
      200: MessageTemplateSchema,
    },
    detail: {
      tags: ['Message Templates'],
      summary: 'Get a message template',
      description: 'Retrieves a specific message template by ID'
    }
  })

  // Update MessageTemplate (PUT - full replacement)
  .put("/api/messages/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Message template not found" };
      }

      const now = new Date().toISOString();
      const messageTemplate: MessageTemplate = {
        id: params.id,
        ...(body as Partial<MessageTemplate>),
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Item: messageTemplate,
        })
      );

      return messageTemplate;
    } catch (error) {
      console.error("Error updating message template:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateMessageTemplate", endpoint: "/api/messages/:id" },
        extra: { messageId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update message template" };
    }
  }, {
    body: MessageTemplateInputSchema,
    response: {
      200: MessageTemplateSchema,
    },
    detail: {
      tags: ['Message Templates'],
      summary: 'Update a message template (full replacement)',
      description: 'Replaces an entire message template with new data'
    }
  })

  // Update MessageTemplate (PATCH - partial update)
  .patch("/api/messages/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Message template not found" };
      }

      const now = new Date().toISOString();
      const messageTemplate: MessageTemplate = {
        ...existing.Item,
        ...(body as Partial<MessageTemplate>),
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Item: messageTemplate,
        })
      );

      return messageTemplate;
    } catch (error) {
      console.error("Error patching message template:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchMessageTemplate", endpoint: "/api/messages/:id" },
        extra: { messageId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch message template" };
    }
  }, {
    body: t.Partial(MessageTemplateInputSchema),
    response: {
      200: MessageTemplateSchema,
    },
    detail: {
      tags: ['Message Templates'],
      summary: 'Partially update a message template',
      description: 'Updates specific fields of a message template'
    }
  })

  // Delete MessageTemplate
  .delete("/api/messages/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Message template not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: MESSAGE_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Message template deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting message template:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteMessageTemplate", endpoint: "/api/messages/:id" },
        extra: { messageId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete message template" };
    }
  }, {
    detail: {
      tags: ['Message Templates'],
      summary: 'Delete a message template',
      description: 'Permanently deletes a message template from DynamoDB'
    }
  })

  // ========================================
  // ChannelTemplate API
  // ========================================

  // Create ChannelTemplate
  .post("/api/channels", async ({ body, set }) => {
    try {
      const channelData = body as Partial<ChannelTemplate>;

      // Validate messageTemplateId reference if provided
      if (channelData.messageTemplateId) {
        const messageExists = await docClient.send(
          new GetCommand({
            TableName: MESSAGE_TEMPLATES_TABLE,
            Key: { id: channelData.messageTemplateId },
          })
        );

        if (!messageExists.Item) {
          set.status = 400;
          return { error: `Referenced message template '${channelData.messageTemplateId}' not found` };
        }
      }

      const id = `channel_${randomUUID()}`;
      const now = new Date().toISOString();

      const channelTemplate: ChannelTemplate = {
        id,
        ...channelData,
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Item: channelTemplate,
        })
      );

      set.status = 201;
      return channelTemplate;
    } catch (error) {
      console.error("Error creating channel template:", error);
      Sentry.captureException(error, {
        tags: { operation: "createChannelTemplate", endpoint: "/api/channels" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create channel template" };
    }
  }, {
    body: ChannelTemplateInputSchema,
    response: {
      201: ChannelTemplateSchema,
    },
    detail: {
      tags: ['Channel Templates'],
      summary: 'Create a channel template',
      description: 'Creates a new channel template in DynamoDB with messageTemplateId validation'
    }
  })

  // List all ChannelTemplates
  .get("/api/channels", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
        })
      );

      return {
        channels: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing channel templates:", error);
      Sentry.captureException(error, {
        tags: { operation: "listChannelTemplates", endpoint: "/api/channels" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list channel templates" };
    }
  }, {
    response: {
      200: t.Object({
        channels: t.Array(ChannelTemplateSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Channel Templates'],
      summary: 'List all channel templates',
      description: 'Retrieves all channel templates from DynamoDB'
    }
  })

  // Get ChannelTemplate by ID
  .get("/api/channels/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Channel template not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting channel template:", error);
      Sentry.captureException(error, {
        tags: { operation: "getChannelTemplate", endpoint: "/api/channels/:id" },
        extra: { channelId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get channel template" };
    }
  }, {
    response: {
      200: ChannelTemplateSchema,
    },
    detail: {
      tags: ['Channel Templates'],
      summary: 'Get a channel template',
      description: 'Retrieves a specific channel template by ID'
    }
  })

  // Update ChannelTemplate (PUT - full replacement)
  .put("/api/channels/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Channel template not found" };
      }

      const channelData = body as Partial<ChannelTemplate>;

      // Validate messageTemplateId reference if provided
      if (channelData.messageTemplateId) {
        const messageExists = await docClient.send(
          new GetCommand({
            TableName: MESSAGE_TEMPLATES_TABLE,
            Key: { id: channelData.messageTemplateId },
          })
        );

        if (!messageExists.Item) {
          set.status = 400;
          return { error: `Referenced message template '${channelData.messageTemplateId}' not found` };
        }
      }

      const now = new Date().toISOString();
      const channelTemplate: ChannelTemplate = {
        id: params.id,
        ...channelData,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Item: channelTemplate,
        })
      );

      return channelTemplate;
    } catch (error) {
      console.error("Error updating channel template:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateChannelTemplate", endpoint: "/api/channels/:id" },
        extra: { channelId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update channel template" };
    }
  }, {
    body: ChannelTemplateInputSchema,
    response: {
      200: ChannelTemplateSchema,
    },
    detail: {
      tags: ['Channel Templates'],
      summary: 'Update a channel template (full replacement)',
      description: 'Replaces an entire channel template with new data'
    }
  })

  // Update ChannelTemplate (PATCH - partial update)
  .patch("/api/channels/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Channel template not found" };
      }

      const channelData = body as Partial<ChannelTemplate>;

      // Validate messageTemplateId reference if provided
      if (channelData.messageTemplateId) {
        const messageExists = await docClient.send(
          new GetCommand({
            TableName: MESSAGE_TEMPLATES_TABLE,
            Key: { id: channelData.messageTemplateId },
          })
        );

        if (!messageExists.Item) {
          set.status = 400;
          return { error: `Referenced message template '${channelData.messageTemplateId}' not found` };
        }
      }

      const now = new Date().toISOString();
      const channelTemplate: ChannelTemplate = {
        ...existing.Item,
        ...channelData,
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Item: channelTemplate,
        })
      );

      return channelTemplate;
    } catch (error) {
      console.error("Error patching channel template:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchChannelTemplate", endpoint: "/api/channels/:id" },
        extra: { channelId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch channel template" };
    }
  }, {
    body: t.Partial(ChannelTemplateInputSchema),
    response: {
      200: ChannelTemplateSchema,
    },
    detail: {
      tags: ['Channel Templates'],
      summary: 'Partially update a channel template',
      description: 'Updates specific fields of a channel template'
    }
  })

  // Delete ChannelTemplate
  .delete("/api/channels/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Channel template not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: CHANNEL_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Channel template deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting channel template:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteChannelTemplate", endpoint: "/api/channels/:id" },
        extra: { channelId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete channel template" };
    }
  }, {
    detail: {
      tags: ['Channel Templates'],
      summary: 'Delete a channel template',
      description: 'Permanently deletes a channel template from DynamoDB'
    }
  })

  // ========================================
  // JourneyTemplate API
  // ========================================

  // Create JourneyTemplate
  .post("/api/journeys", async ({ body, set }) => {
    try {
      const journeyData = body as Partial<JourneyTemplate>;

      // Validate channelTemplateId references if channels array provided
      if (journeyData.channels && Array.isArray(journeyData.channels)) {
        for (let i = 0; i < journeyData.channels.length; i++) {
          const channel = journeyData.channels[i];
          if (channel.channelTemplateId) {
            const channelExists = await docClient.send(
              new GetCommand({
                TableName: CHANNEL_TEMPLATES_TABLE,
                Key: { id: channel.channelTemplateId },
              })
            );

            if (!channelExists.Item) {
              set.status = 400;
              return { error: `Referenced channel template '${channel.channelTemplateId}' not found in channels[${i}]` };
            }
          }
        }
      }

      const id = `journey_${randomUUID()}`;
      const now = new Date().toISOString();

      const journeyTemplate: JourneyTemplate = {
        id,
        ...journeyData,
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Item: journeyTemplate,
        })
      );

      set.status = 201;
      return journeyTemplate;
    } catch (error) {
      console.error("Error creating journey template:", error);
      Sentry.captureException(error, {
        tags: { operation: "createJourneyTemplate", endpoint: "/api/journeys" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create journey template" };
    }
  }, {
    body: JourneyTemplateInputSchema,
    response: {
      201: JourneyTemplateSchema,
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'Create a journey template',
      description: 'Creates a new journey template in DynamoDB with channelTemplateId validation'
    }
  })

  // List all JourneyTemplates
  .get("/api/journeys", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
        })
      );

      return {
        journeys: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing journey templates:", error);
      Sentry.captureException(error, {
        tags: { operation: "listJourneyTemplates", endpoint: "/api/journeys" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list journey templates" };
    }
  }, {
    response: {
      200: t.Object({
        journeys: t.Array(JourneyTemplateSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'List all journey templates',
      description: 'Retrieves all journey templates from DynamoDB'
    }
  })

  // Get JourneyTemplate by ID
  .get("/api/journeys/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Journey template not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting journey template:", error);
      Sentry.captureException(error, {
        tags: { operation: "getJourneyTemplate", endpoint: "/api/journeys/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get journey template" };
    }
  }, {
    response: {
      200: JourneyTemplateSchema,
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'Get a journey template',
      description: 'Retrieves a specific journey template by ID'
    }
  })

  // Get JourneyTemplate by name
  .get("/api/journeys/by-name/:name", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          FilterExpression: "#name = :name",
          ExpressionAttributeNames: {
            "#name": "name",
          },
          ExpressionAttributeValues: {
            ":name": params.name,
          },
        })
      );

      if (!result.Items || result.Items.length === 0) {
        set.status = 404;
        return { error: "Journey template not found" };
      }

      // Return the first matching template
      return result.Items[0];
    } catch (error) {
      console.error("Error getting journey template by name:", error);
      Sentry.captureException(error, {
        tags: { operation: "getJourneyTemplateByName", endpoint: "/api/journeys/by-name/:name" },
        extra: { journeyName: params.name },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get journey template by name" };
    }
  }, {
    response: {
      200: JourneyTemplateSchema,
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'Get a journey template by name',
      description: 'Retrieves a journey template by matching the name field'
    }
  })

  // Update JourneyTemplate (PUT - full replacement)
  .put("/api/journeys/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey template not found" };
      }

      const journeyData = body as Partial<JourneyTemplate>;

      // Validate channelTemplateId references if channels array provided
      if (journeyData.channels && Array.isArray(journeyData.channels)) {
        for (let i = 0; i < journeyData.channels.length; i++) {
          const channel = journeyData.channels[i];
          if (channel.channelTemplateId) {
            const channelExists = await docClient.send(
              new GetCommand({
                TableName: CHANNEL_TEMPLATES_TABLE,
                Key: { id: channel.channelTemplateId },
              })
            );

            if (!channelExists.Item) {
              set.status = 400;
              return { error: `Referenced channel template '${channel.channelTemplateId}' not found in channels[${i}]` };
            }
          }
        }
      }

      const now = new Date().toISOString();
      const journeyTemplate: JourneyTemplate = {
        id: params.id,
        ...journeyData,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Item: journeyTemplate,
        })
      );

      return journeyTemplate;
    } catch (error) {
      console.error("Error updating journey template:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateJourneyTemplate", endpoint: "/api/journeys/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update journey template" };
    }
  }, {
    body: JourneyTemplateInputSchema,
    response: {
      200: JourneyTemplateSchema,
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'Update a journey template (full replacement)',
      description: 'Replaces an entire journey template with new data'
    }
  })

  // Update JourneyTemplate (PATCH - partial update)
  .patch("/api/journeys/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey template not found" };
      }

      const journeyData = body as Partial<JourneyTemplate>;

      // Validate channelTemplateId references if channels array provided
      if (journeyData.channels && Array.isArray(journeyData.channels)) {
        for (let i = 0; i < journeyData.channels.length; i++) {
          const channel = journeyData.channels[i];
          if (channel.channelTemplateId) {
            const channelExists = await docClient.send(
              new GetCommand({
                TableName: CHANNEL_TEMPLATES_TABLE,
                Key: { id: channel.channelTemplateId },
              })
            );

            if (!channelExists.Item) {
              set.status = 400;
              return { error: `Referenced channel template '${channel.channelTemplateId}' not found in channels[${i}]` };
            }
          }
        }
      }

      const now = new Date().toISOString();
      const journeyTemplate: JourneyTemplate = {
        ...existing.Item,
        ...journeyData,
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Item: journeyTemplate,
        })
      );

      return journeyTemplate;
    } catch (error) {
      console.error("Error patching journey template:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchJourneyTemplate", endpoint: "/api/journeys/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch journey template" };
    }
  }, {
    body: t.Partial(JourneyTemplateInputSchema),
    response: {
      200: JourneyTemplateSchema,
    },
    detail: {
      tags: ['Journey Templates'],
      summary: 'Partially update a journey template',
      description: 'Updates specific fields of a journey template'
    }
  })

  // Delete JourneyTemplate
  .delete("/api/journeys/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey template not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: JOURNEY_TEMPLATES_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Journey template deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting journey template:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteJourneyTemplate", endpoint: "/api/journeys/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete journey template" };
    }
  }, {
    detail: {
      tags: ['Journey Templates'],
      summary: 'Delete a journey template',
      description: 'Permanently deletes a journey template from DynamoDB'
    }
  })

  // ========================================
  // ViewerConfig API
  // ========================================

  // Create ViewerConfig
  .post("/api/viewer-configs", async ({ body, set }) => {
    try {
      const id = `viewer_${randomUUID()}`;
      const now = new Date().toISOString();

      const viewerConfig: ViewerConfig = {
        id,
        ...(body as Partial<ViewerConfig>),
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Item: viewerConfig,
        })
      );

      set.status = 201;
      return viewerConfig;
    } catch (error) {
      console.error("Error creating viewer config:", error);
      Sentry.captureException(error, {
        tags: { operation: "createViewerConfig", endpoint: "/api/viewer-configs" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create viewer config" };
    }
  }, {
    body: ViewerConfigInputSchema,
    response: {
      201: ViewerConfigSchema,
    },
    detail: {
      tags: ['Viewer Configs'],
      summary: 'Create a viewer config',
      description: 'Creates a new PDF viewer configuration in DynamoDB'
    }
  })

  // List all ViewerConfigs
  .get("/api/viewer-configs", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: VIEWER_CONFIGS_TABLE,
        })
      );

      return {
        configs: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing viewer configs:", error);
      Sentry.captureException(error, {
        tags: { operation: "listViewerConfigs", endpoint: "/api/viewer-configs" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list viewer configs" };
    }
  }, {
    response: {
      200: t.Object({
        configs: t.Array(ViewerConfigSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Viewer Configs'],
      summary: 'List all viewer configs',
      description: 'Retrieves all PDF viewer configurations from DynamoDB'
    }
  })

  // Get ViewerConfig by ID
  .get("/api/viewer-configs/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Viewer config not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting viewer config:", error);
      Sentry.captureException(error, {
        tags: { operation: "getViewerConfig", endpoint: "/api/viewer-configs/:id" },
        extra: { viewerId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get viewer config" };
    }
  }, {
    response: {
      200: ViewerConfigSchema,
    },
    detail: {
      tags: ['Viewer Configs'],
      summary: 'Get a viewer config',
      description: 'Retrieves a specific PDF viewer configuration by ID'
    }
  })

  // Update ViewerConfig (PUT - full replacement)
  .put("/api/viewer-configs/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Viewer config not found" };
      }

      const now = new Date().toISOString();
      const viewerConfig: ViewerConfig = {
        id: params.id,
        ...(body as Partial<ViewerConfig>),
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Item: viewerConfig,
        })
      );

      return viewerConfig;
    } catch (error) {
      console.error("Error updating viewer config:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateViewerConfig", endpoint: "/api/viewer-configs/:id" },
        extra: { viewerId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update viewer config" };
    }
  }, {
    body: ViewerConfigInputSchema,
    response: {
      200: ViewerConfigSchema,
    },
    detail: {
      tags: ['Viewer Configs'],
      summary: 'Update a viewer config (full replacement)',
      description: 'Replaces an entire PDF viewer configuration with new data'
    }
  })

  // Update ViewerConfig (PATCH - partial update)
  .patch("/api/viewer-configs/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Viewer config not found" };
      }

      const now = new Date().toISOString();
      const viewerConfig: ViewerConfig = {
        ...existing.Item,
        ...(body as Partial<ViewerConfig>),
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Item: viewerConfig,
        })
      );

      return viewerConfig;
    } catch (error) {
      console.error("Error patching viewer config:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchViewerConfig", endpoint: "/api/viewer-configs/:id" },
        extra: { viewerId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch viewer config" };
    }
  }, {
    body: t.Partial(ViewerConfigInputSchema),
    response: {
      200: ViewerConfigSchema,
    },
    detail: {
      tags: ['Viewer Configs'],
      summary: 'Partially update a viewer config',
      description: 'Updates specific fields of a PDF viewer configuration'
    }
  })

  // Delete ViewerConfig
  .delete("/api/viewer-configs/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Viewer config not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: VIEWER_CONFIGS_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Viewer config deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting viewer config:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteViewerConfig", endpoint: "/api/viewer-configs/:id" },
        extra: { viewerId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete viewer config" };
    }
  }, {
    detail: {
      tags: ['Viewer Configs'],
      summary: 'Delete a viewer config',
      description: 'Permanently deletes a PDF viewer configuration from DynamoDB'
    }
  })

  // ========================================
  // Journey API (Journey Instances)
  // ========================================

  // Create Journey
  .post("/api/journey-instances", async ({ body, set }) => {
    try {
      const id = `journey_inst_${randomUUID()}`;
      const now = new Date().toISOString();

      const journey: Journey = {
        id,
        ...(body as Partial<Journey>),
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEYS_TABLE,
          Item: journey,
        })
      );

      set.status = 201;
      return journey;
    } catch (error) {
      console.error("Error creating journey:", error);
      Sentry.captureException(error, {
        tags: { operation: "createJourney", endpoint: "/api/journey-instances" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create journey" };
    }
  }, {
    body: JourneyInputSchema,
    response: {
      201: JourneySchema,
    },
    detail: {
      tags: ['Journeys'],
      summary: 'Create a journey instance',
      description: 'Creates a new journey instance in DynamoDB'
    }
  })

  // List all Journeys
  .get("/api/journey-instances", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: JOURNEYS_TABLE,
        })
      );

      return {
        journeys: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing journeys:", error);
      Sentry.captureException(error, {
        tags: { operation: "listJourneys", endpoint: "/api/journey-instances" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list journeys" };
    }
  }, {
    response: {
      200: t.Object({
        journeys: t.Array(JourneySchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Journeys'],
      summary: 'List all journey instances',
      description: 'Retrieves all journey instances from DynamoDB'
    }
  })

  // Get Journey by ID
  .get("/api/journey-instances/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: JOURNEYS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Journey not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting journey:", error);
      Sentry.captureException(error, {
        tags: { operation: "getJourney", endpoint: "/api/journey-instances/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get journey" };
    }
  }, {
    response: {
      200: JourneySchema,
    },
    detail: {
      tags: ['Journeys'],
      summary: 'Get a journey instance',
      description: 'Retrieves a specific journey instance by ID'
    }
  })

  // Update Journey (PUT - full replacement)
  .put("/api/journey-instances/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEYS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey not found" };
      }

      const now = new Date().toISOString();
      const journey: Journey = {
        id: params.id,
        ...(body as Partial<Journey>),
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEYS_TABLE,
          Item: journey,
        })
      );

      return journey;
    } catch (error) {
      console.error("Error updating journey:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateJourney", endpoint: "/api/journey-instances/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update journey" };
    }
  }, {
    body: JourneyInputSchema,
    response: {
      200: JourneySchema,
    },
    detail: {
      tags: ['Journeys'],
      summary: 'Update a journey instance (full replacement)',
      description: 'Replaces an entire journey instance with new data'
    }
  })

  // Update Journey (PATCH - partial update)
  .patch("/api/journey-instances/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEYS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey not found" };
      }

      const now = new Date().toISOString();
      const journey: Journey = {
        ...existing.Item,
        ...(body as Partial<Journey>),
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: JOURNEYS_TABLE,
          Item: journey,
        })
      );

      return journey;
    } catch (error) {
      console.error("Error patching journey:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchJourney", endpoint: "/api/journey-instances/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch journey" };
    }
  }, {
    body: t.Partial(JourneyInputSchema),
    response: {
      200: JourneySchema,
    },
    detail: {
      tags: ['Journeys'],
      summary: 'Partially update a journey instance',
      description: 'Updates specific fields of a journey instance'
    }
  })

  // Delete Journey
  .delete("/api/journey-instances/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: JOURNEYS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Journey not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: JOURNEYS_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Journey deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting journey:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteJourney", endpoint: "/api/journey-instances/:id" },
        extra: { journeyId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete journey" };
    }
  }, {
    detail: {
      tags: ['Journeys'],
      summary: 'Delete a journey instance',
      description: 'Permanently deletes a journey instance from DynamoDB'
    }
  })

  // ========================================
  // WebHook API
  // ========================================

  // Create WebHook
  .post("/api/webhooks", async ({ body, set }) => {
    try {
      const id = `webhook_${randomUUID()}`;
      const now = new Date().toISOString();

      const webhook: WebHook = {
        id,
        ...(body as Partial<WebHook>),
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: WEBHOOKS_TABLE,
          Item: webhook,
        })
      );

      set.status = 201;
      return webhook;
    } catch (error) {
      console.error("Error creating webhook:", error);
      Sentry.captureException(error, {
        tags: { operation: "createWebHook", endpoint: "/api/webhooks" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create webhook" };
    }
  }, {
    body: WebHookInputSchema,
    response: {
      201: WebHookSchema,
    },
    detail: {
      tags: ['WebHooks'],
      summary: 'Create a webhook',
      description: 'Creates a new webhook configuration in DynamoDB'
    }
  })

  // List all WebHooks
  .get("/api/webhooks", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: WEBHOOKS_TABLE,
        })
      );

      return {
        webhooks: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing webhooks:", error);
      Sentry.captureException(error, {
        tags: { operation: "listWebHooks", endpoint: "/api/webhooks" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list webhooks" };
    }
  }, {
    response: {
      200: t.Object({
        webhooks: t.Array(WebHookSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['WebHooks'],
      summary: 'List all webhooks',
      description: 'Retrieves all webhook configurations from DynamoDB'
    }
  })

  // Get WebHook by ID
  .get("/api/webhooks/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: WEBHOOKS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Webhook not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting webhook:", error);
      Sentry.captureException(error, {
        tags: { operation: "getWebHook", endpoint: "/api/webhooks/:id" },
        extra: { webhookId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get webhook" };
    }
  }, {
    response: {
      200: WebHookSchema,
    },
    detail: {
      tags: ['WebHooks'],
      summary: 'Get a webhook',
      description: 'Retrieves a specific webhook configuration by ID'
    }
  })

  // Update WebHook (PUT - full replacement)
  .put("/api/webhooks/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: WEBHOOKS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Webhook not found" };
      }

      const now = new Date().toISOString();
      const webhook: WebHook = {
        id: params.id,
        ...(body as Partial<WebHook>),
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: WEBHOOKS_TABLE,
          Item: webhook,
        })
      );

      return webhook;
    } catch (error) {
      console.error("Error updating webhook:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateWebHook", endpoint: "/api/webhooks/:id" },
        extra: { webhookId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update webhook" };
    }
  }, {
    body: WebHookInputSchema,
    response: {
      200: WebHookSchema,
    },
    detail: {
      tags: ['WebHooks'],
      summary: 'Update a webhook (full replacement)',
      description: 'Replaces an entire webhook configuration with new data'
    }
  })

  // Update WebHook (PATCH - partial update)
  .patch("/api/webhooks/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: WEBHOOKS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Webhook not found" };
      }

      const now = new Date().toISOString();
      const webhook: WebHook = {
        ...existing.Item,
        ...(body as Partial<WebHook>),
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: WEBHOOKS_TABLE,
          Item: webhook,
        })
      );

      return webhook;
    } catch (error) {
      console.error("Error patching webhook:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchWebHook", endpoint: "/api/webhooks/:id" },
        extra: { webhookId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch webhook" };
    }
  }, {
    body: t.Partial(WebHookInputSchema),
    response: {
      200: WebHookSchema,
    },
    detail: {
      tags: ['WebHooks'],
      summary: 'Partially update a webhook',
      description: 'Updates specific fields of a webhook configuration'
    }
  })

  // Delete WebHook
  .delete("/api/webhooks/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: WEBHOOKS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Webhook not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: WEBHOOKS_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Webhook deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting webhook:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteWebHook", endpoint: "/api/webhooks/:id" },
        extra: { webhookId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete webhook" };
    }
  }, {
    detail: {
      tags: ['WebHooks'],
      summary: 'Delete a webhook',
      description: 'Permanently deletes a webhook configuration from DynamoDB'
    }
  })

  // ========================================
  // Organization API
  // ========================================

  // Create Organization
  .post("/api/organizations", async ({ body, set }) => {
    try {
      const id = `org_${randomUUID()}`;
      const now = new Date().toISOString();

      const organization: Organization = {
        id,
        ...(body as Partial<Organization>),
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: ORGANIZATIONS_TABLE,
          Item: organization,
        })
      );

      set.status = 201;
      return organization;
    } catch (error) {
      console.error("Error creating organization:", error);
      Sentry.captureException(error, {
        tags: { operation: "createOrganization", endpoint: "/api/organizations" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to create organization" };
    }
  }, {
    body: OrganizationInputSchema,
    response: {
      201: OrganizationSchema,
    },
    detail: {
      tags: ['Organizations'],
      summary: 'Create an organization',
      description: 'Creates a new organization in DynamoDB'
    }
  })

  // List all Organizations
  .get("/api/organizations", async ({ set }) => {
    try {
      const result = await docClient.send(
        new ScanCommand({
          TableName: ORGANIZATIONS_TABLE,
        })
      );

      return {
        organizations: result.Items || [],
        count: result.Count || 0,
      };
    } catch (error) {
      console.error("Error listing organizations:", error);
      Sentry.captureException(error, {
        tags: { operation: "listOrganizations", endpoint: "/api/organizations" },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to list organizations" };
    }
  }, {
    response: {
      200: t.Object({
        organizations: t.Array(OrganizationSchema),
        count: t.Number(),
      }),
    },
    detail: {
      tags: ['Organizations'],
      summary: 'List all organizations',
      description: 'Retrieves all organizations from DynamoDB'
    }
  })

  // Get Organization by ID
  .get("/api/organizations/:id", async ({ params, set }) => {
    try {
      const result = await docClient.send(
        new GetCommand({
          TableName: ORGANIZATIONS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!result.Item) {
        set.status = 404;
        return { error: "Organization not found" };
      }

      return result.Item;
    } catch (error) {
      console.error("Error getting organization:", error);
      Sentry.captureException(error, {
        tags: { operation: "getOrganization", endpoint: "/api/organizations/:id" },
        extra: { organizationId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to get organization" };
    }
  }, {
    response: {
      200: OrganizationSchema,
    },
    detail: {
      tags: ['Organizations'],
      summary: 'Get an organization',
      description: 'Retrieves a specific organization by ID'
    }
  })

  // Update Organization (PUT - full replacement)
  .put("/api/organizations/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: ORGANIZATIONS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Organization not found" };
      }

      const now = new Date().toISOString();
      const organization: Organization = {
        id: params.id,
        ...(body as Partial<Organization>),
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: ORGANIZATIONS_TABLE,
          Item: organization,
        })
      );

      return organization;
    } catch (error) {
      console.error("Error updating organization:", error);
      Sentry.captureException(error, {
        tags: { operation: "updateOrganization", endpoint: "/api/organizations/:id" },
        extra: { organizationId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to update organization" };
    }
  }, {
    body: OrganizationInputSchema,
    response: {
      200: OrganizationSchema,
    },
    detail: {
      tags: ['Organizations'],
      summary: 'Update an organization (full replacement)',
      description: 'Replaces an entire organization with new data'
    }
  })

  // Update Organization (PATCH - partial update)
  .patch("/api/organizations/:id", async ({ params, body, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: ORGANIZATIONS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Organization not found" };
      }

      const now = new Date().toISOString();
      const organization: Organization = {
        ...existing.Item,
        ...(body as Partial<Organization>),
        id: params.id,
        createdAt: existing.Item.createdAt,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: ORGANIZATIONS_TABLE,
          Item: organization,
        })
      );

      return organization;
    } catch (error) {
      console.error("Error patching organization:", error);
      Sentry.captureException(error, {
        tags: { operation: "patchOrganization", endpoint: "/api/organizations/:id" },
        extra: { organizationId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to patch organization" };
    }
  }, {
    body: t.Partial(OrganizationInputSchema),
    response: {
      200: OrganizationSchema,
    },
    detail: {
      tags: ['Organizations'],
      summary: 'Partially update an organization',
      description: 'Updates specific fields of an organization'
    }
  })

  // Delete Organization
  .delete("/api/organizations/:id", async ({ params, set }) => {
    try {
      // Check if exists
      const existing = await docClient.send(
        new GetCommand({
          TableName: ORGANIZATIONS_TABLE,
          Key: { id: params.id },
        })
      );

      if (!existing.Item) {
        set.status = 404;
        return { error: "Organization not found" };
      }

      await docClient.send(
        new DeleteCommand({
          TableName: ORGANIZATIONS_TABLE,
          Key: { id: params.id },
        })
      );

      return {
        message: "Organization deleted successfully",
        id: params.id,
      };
    } catch (error) {
      console.error("Error deleting organization:", error);
      Sentry.captureException(error, {
        tags: { operation: "deleteOrganization", endpoint: "/api/organizations/:id" },
        extra: { organizationId: params.id },
        level: "error",
      });
      set.status = 500;
      return { error: "Failed to delete organization" };
    }
  }, {
    detail: {
      tags: ['Organizations'],
      summary: 'Delete an organization',
      description: 'Permanently deletes an organization from DynamoDB'
    }
  })

  .listen(PORT);

console.log(`🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`);
console.log(`📚 OpenAPI docs available at http://${app.server?.hostname}:${app.server?.port}/openapi`);
