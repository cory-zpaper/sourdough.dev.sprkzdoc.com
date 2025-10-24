import * as Sentry from "@sentry/bun";
import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { openapi } from "@elysiajs/openapi";
import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectCommand, HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, GetCommand, DeleteCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";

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
}

const pdfStore = new Map<string, PDFMetadata>();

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

        // Get object metadata to retrieve original filename
        const headCommand = new HeadObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: object.Key,
        });

        const headResponse = await s3Client.send(headCommand);

        // Reconstruct metadata from S3 object
        const metadata: PDFMetadata = {
          id,
          filename: headResponse.Metadata?.filename || object.Key.split('/').pop() || 'unknown.pdf',
          size: object.Size || 0,
          uploadedAt: object.LastModified?.toISOString() || new Date().toISOString(),
          s3Key: object.Key,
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
        { name: "Metadata", description: "PDF metadata storage and retrieval operations" }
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

      // Generate unique ID and S3 key
      const id = `pdf_${randomUUID()}`;
      const s3Key = `pdfs/${id}.pdf`;

      // Read file buffer
      const buffer = await file.arrayBuffer();
      const fileBuffer = Buffer.from(buffer);

      // Upload to S3 with filename in metadata
      const uploadCommand = new PutObjectCommand({
        Bucket: S3_BUCKET_NAME,
        Key: s3Key,
        Body: fileBuffer,
        ContentType: "application/pdf",
        Metadata: {
          filename: file.name || "unknown.pdf",
        },
      });

      await s3Client.send(uploadCommand);

      // Store metadata
      const metadata: PDFMetadata = {
        id,
        filename: file.name || "unknown.pdf",
        size: file.size || fileBuffer.length,
        uploadedAt: new Date().toISOString(),
        s3Key,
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
    detail: {
      tags: ['PDF Management'],
      summary: 'Upload a PDF',
      description: 'Uploads a PDF document to S3'
    }
  })

  // List all PDFs
  .get("/api/pdfs", () => {
    const pdfs = Array.from(pdfStore.values());
    return {
      pdfs,
      count: pdfs.length,
    };
  }, {
    detail: {
      tags: ['PDF Management'],
      summary: 'List all PDFs',
      description: 'Retrieves a list of all PDF documents stored in S3'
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
      // Generate presigned URL for download (valid for 1 hour)
      const downloadUrl = await getSignedUrl(
        s3Client,
        new GetObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: metadata.s3Key,
        }),
        { expiresIn: 3600 } // 1 hour
      );

      return {
        ...metadata,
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
    detail: {
      tags: ['PDF Management'],
      summary: 'Get PDF details',
      description: 'Retrieves details about a specific PDF document including a presigned download URL'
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
    detail: {
      tags: ['Metadata'],
      summary: 'Create or update PDF metadata',
      description: 'Associates JSON metadata with a PDF document using its S3 key/ID. Creates new metadata or updates existing metadata.'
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
    detail: {
      tags: ['Metadata'],
      summary: 'List all metadata',
      description: 'Retrieves all PDF metadata entries stored in DynamoDB'
    }
  })

  .listen(PORT);

console.log(`🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`);
console.log(`📚 OpenAPI docs available at http://${app.server?.hostname}:${app.server?.port}/openapi`);
