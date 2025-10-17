# Infrastructure Resources Guide

This document describes the AWS infrastructure resources available for your API, based on the `infra.sprkzdoc.com` Terraform project. These resources can be optionally integrated into your Bun + Elysia API.

## Overview

The infrastructure includes:
- 🗄️ **MySQL Database** (RDS)
- ⚡ **Redis Cache** (ElastiCache Valkey)
- 📦 **S3 Buckets** (6 buckets for various purposes)
- 🔐 **Secrets Manager** (for credentials and configuration)
- 📊 **CloudWatch Logs** (for monitoring)

## Quick Reference

| Resource | Name/Identifier | Environment Variable |
|----------|----------------|---------------------|
| RDS MySQL | `sprkzdoc-mysql-dev` | `DB_HOST` |
| ElastiCache Redis | `sprkzdoc-valkey-dev` | `REDIS_HOST` |
| Private Storage | `sprkzdoc-private-dev` | `S3_PRIVATE_BUCKET` |
| Static Assets | `sprkzdoc-static-assets-dev` | `S3_STATIC_BUCKET` |
| PDF Templates | `sprkzdoc-pdf-templates-dev` | `S3_PDF_BUCKET` |
| Incoming Emails | `sprkzdoc-incoming-emails-dev` | `S3_EMAIL_BUCKET` |
| Logs | `sprkzdoc-logs-dev` | `S3_LOGS_BUCKET` |
| FormMan | `sprkzdoc-formman-dev` | `S3_FORMMAN_BUCKET` |

---

## 🗄️ MySQL Database (RDS)

### Configuration

**Instance Details:**
- Identifier: `sprkzdoc-mysql-dev`
- Instance Class: `db.t3.micro`
- Engine: MySQL
- Database Name: `sprkzdoc_db`
- Port: `3306`
- Storage: 20 GB (auto-scales to 100 GB)
- Backup Retention: 1 day

**Credentials Location:**
- Secrets Manager: `dev/sprkzdoc/rds/mysql/master`
- Contains: `username`, `password`, `host`, `port`, `dbname`

### Environment Variables

Add these to your `deploy.sh` task definition or `.env` file:

```bash
DB_HOST=sprkzdoc-mysql-dev.<random>.us-west-2.rds.amazonaws.com
DB_USER=admin
DB_NAME=sprkzdoc_db
DB_PORT=3306
DB_POOL_SIZE=10
```

For the password, reference the secret:

```json
{
  "secrets": [{
    "name": "DB_PASSWORD",
    "valueFrom": "arn:aws:secretsmanager:us-west-2:ACCOUNT_ID:secret:dev/sprkzdoc/rds/mysql/master:password::"
  }]
}
```

### Usage in Code

#### Using Bun's Native MySQL Support

Bun has built-in MySQL support - no external packages needed!

```typescript
import { SQL } from "bun";

// Create connection
const db = new SQL({
  hostname: process.env.DB_HOST!,
  port: parseInt(process.env.DB_PORT || "3306"),
  username: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  database: process.env.DB_NAME!,
});

// Query examples
app.get("/api/users", async () => {
  const users = await db`SELECT * FROM users LIMIT 10`;
  return Array.from(users);
});

app.post("/api/users", async ({ body }) => {
  const { name, email } = body as any;
  const result = await db`
    INSERT INTO users (name, email)
    VALUES (${name}, ${email})
  `;
  return { id: result.lastInsertRowid, name, email };
});

app.get("/api/users/:id", async ({ params }) => {
  const user = await db`SELECT * FROM users WHERE id = ${params.id}`;
  return user[0] || { error: "User not found" };
});
```

#### Using Connection Pooling

For production applications with high concurrency:

```typescript
class ConnectionPool {
  private connections: SQL[] = [];
  private readonly poolSize: number;

  constructor(poolSize: number = 10) {
    this.poolSize = poolSize;
    for (let i = 0; i < poolSize; i++) {
      this.connections.push(new SQL({
        hostname: process.env.DB_HOST!,
        port: parseInt(process.env.DB_PORT || "3306"),
        username: process.env.DB_USER!,
        password: process.env.DB_PASSWORD!,
        database: process.env.DB_NAME!,
      }));
    }
  }

  async query<T>(query: TemplateStringsArray, ...values: any[]): Promise<T[]> {
    const conn = this.connections[Math.floor(Math.random() * this.poolSize)];
    return Array.from(await conn(query, ...values)) as T[];
  }

  close() {
    this.connections.forEach(conn => conn.close());
  }
}

// Initialize pool
const db = new ConnectionPool(parseInt(process.env.DB_POOL_SIZE || "10"));

// Use in endpoints
app.get("/api/products", async () => {
  const products = await db.query`SELECT * FROM products`;
  return { products };
});
```

#### Schema Initialization

```typescript
// Run on app startup
async function initializeDatabase() {
  await db`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  await db`
    CREATE TABLE IF NOT EXISTS products (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      stock INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;

  console.log("✅ Database schema initialized");
}

// Call before starting server
await initializeDatabase();
app.listen(PORT);
```

---

## ⚡ Redis Cache (ElastiCache Valkey)

### Configuration

**Cluster Details:**
- Identifier: `sprkzdoc-valkey-dev`
- Node Type: `cache.t4g.small`
- Engine: Valkey 8.0 (Redis fork)
- Port: `6379`
- Auth Token: Enabled

**Credentials Location:**
- Auth Token: `dev/sprkzdoc/elasticache/valkey/auth`
- Config: `dev/sprkzdoc/elasticache/valkey/config`

### Environment Variables

```bash
REDIS_HOST=sprkzdoc-valkey-dev.xxxxx.usw2.cache.amazonaws.com
REDIS_PORT=6379
CACHE_TTL=300
```

For the auth token, reference the secret:

```json
{
  "secrets": [{
    "name": "REDIS_AUTH_TOKEN",
    "valueFrom": "arn:aws:secretsmanager:us-west-2:ACCOUNT_ID:secret:dev/sprkzdoc/elasticache/valkey/auth:token::"
  }]
}
```

### Usage in Code

#### Install ioredis

```bash
bun add ioredis
```

#### Basic Usage

```typescript
import Redis from "ioredis";

// Create Redis client
const redis = new Redis({
  host: process.env.REDIS_HOST!,
  port: parseInt(process.env.REDIS_PORT || "6379"),
  password: process.env.REDIS_AUTH_TOKEN,
  retryStrategy(times) {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redis.on("connect", () => console.log("✅ Redis connected"));
redis.on("error", (err) => console.error("❌ Redis error:", err));

// Cache examples
app.get("/api/products/:id", async ({ params }) => {
  const cacheKey = `product:${params.id}`;

  // Try cache first
  const cached = await redis.get(cacheKey);
  if (cached) {
    return { ...JSON.parse(cached), cached: true };
  }

  // Fetch from database
  const product = await db`SELECT * FROM products WHERE id = ${params.id}`;

  // Store in cache for 5 minutes
  await redis.setex(cacheKey, 300, JSON.stringify(product[0]));

  return { ...product[0], cached: false };
});
```

#### Cache-Aside Pattern

```typescript
class CacheManager {
  constructor(private redis: Redis, private ttl: number = 300) {}

  async get<T>(key: string): Promise<T | null> {
    const cached = await this.redis.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  async set(key: string, value: any, ttl?: number): Promise<void> {
    await this.redis.setex(
      key,
      ttl || this.ttl,
      JSON.stringify(value)
    );
  }

  async delete(key: string): Promise<void> {
    await this.redis.del(key);
  }

  async invalidatePattern(pattern: string): Promise<number> {
    const keys = await this.redis.keys(pattern);
    if (keys.length === 0) return 0;
    return await this.redis.del(...keys);
  }
}

// Initialize
const cache = new CacheManager(redis, parseInt(process.env.CACHE_TTL || "300"));

// Use in endpoints
app.get("/api/users", async () => {
  const cached = await cache.get<any[]>("users:all");
  if (cached) return { users: cached, cached: true };

  const users = await db.query`SELECT * FROM users`;
  await cache.set("users:all", users, 300);

  return { users, cached: false };
});

app.post("/api/users", async ({ body }) => {
  const user = body as any;
  await db`INSERT INTO users (name, email) VALUES (${user.name}, ${user.email})`;

  // Invalidate cache
  await cache.invalidatePattern("users:*");

  return { success: true };
});
```

#### Session Management

```typescript
class SessionManager {
  constructor(private redis: Redis) {}

  async createSession(userId: string, data: any): Promise<string> {
    const sessionId = crypto.randomUUID();
    const sessionKey = `session:${sessionId}`;

    await this.redis.setex(
      sessionKey,
      3600, // 1 hour
      JSON.stringify({ userId, ...data, createdAt: Date.now() })
    );

    return sessionId;
  }

  async getSession(sessionId: string): Promise<any | null> {
    const data = await this.redis.get(`session:${sessionId}`);
    return data ? JSON.parse(data) : null;
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.redis.del(`session:${sessionId}`);
  }

  async refreshSession(sessionId: string): Promise<void> {
    await this.redis.expire(`session:${sessionId}`, 3600);
  }
}

// Use in app
const sessions = new SessionManager(redis);

app.post("/api/login", async ({ body }) => {
  // Authenticate user...
  const sessionId = await sessions.createSession(userId, { role: "user" });
  return { sessionId };
});

app.get("/api/protected", async ({ headers }) => {
  const sessionId = headers["x-session-id"];
  const session = await sessions.getSession(sessionId);

  if (!session) {
    return { error: "Unauthorized" };
  }

  await sessions.refreshSession(sessionId);
  return { data: "protected data", user: session.userId };
});
```

---

## 📦 S3 Buckets

### Available Buckets

#### 1. Private Storage (`sprkzdoc-private-dev`)

**Purpose:** Private file storage with versioning

**Features:**
- ✅ Versioning enabled (90 days retention)
- ✅ Lifecycle policy (transitions to IA after 90 days)
- ✅ Server-side encryption

**Usage:**

```typescript
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3 = new S3Client({ region: "us-west-2" });
const PRIVATE_BUCKET = "sprkzdoc-private-dev";

// Upload file
app.post("/api/upload", async ({ body }) => {
  const { filename, content, userId } = body as any;

  const command = new PutObjectCommand({
    Bucket: PRIVATE_BUCKET,
    Key: `users/${userId}/${filename}`,
    Body: Buffer.from(content, "base64"),
    ContentType: "application/octet-stream",
  });

  await s3.send(command);

  return { success: true, key: `users/${userId}/${filename}` };
});

// Generate presigned URL for download
app.get("/api/files/:userId/:filename", async ({ params }) => {
  const command = new GetObjectCommand({
    Bucket: PRIVATE_BUCKET,
    Key: `users/${params.userId}/${params.filename}`,
  });

  const url = await getSignedUrl(s3, command, { expiresIn: 3600 });

  return { downloadUrl: url };
});
```

#### 2. Static Assets (`sprkzdoc-static-assets-dev`)

**Purpose:** Public static files served via CloudFront

**Features:**
- ❌ No versioning
- ✅ CloudFront CDN distribution
- ✅ Public read access

**Usage:**

```bash
# Upload static files
aws s3 sync ./public s3://sprkzdoc-static-assets-dev/viewer/

# Access via CloudFront
https://viewer.dev.sprkzdoc.com/logo.png
```

#### 3. PDF Templates (`sprkzdoc-pdf-templates-dev`)

**Purpose:** PDF template storage with versioning

**Features:**
- ✅ Versioning enabled (30 days retention)
- ✅ Lifecycle policy (transitions to IA after 90 days)

**Usage:**

```typescript
app.get("/api/pdf/:template", async ({ params }) => {
  const command = new GetObjectCommand({
    Bucket: "sprkzdoc-pdf-templates-dev",
    Key: `templates/${params.template}.pdf`,
  });

  const response = await s3.send(command);
  const buffer = await response.Body?.transformToByteArray();

  return new Response(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${params.template}.pdf"`,
    },
  });
});
```

#### 4. Incoming Emails (`sprkzdoc-incoming-emails-dev`)

**Purpose:** SES incoming email storage

**Features:**
- ❌ No versioning
- ✅ Lifecycle policy (transitions to IA after 30 days, deletes after 90 days)

**Usage:**

```typescript
app.get("/api/emails/:messageId", async ({ params }) => {
  const command = new GetObjectCommand({
    Bucket: "sprkzdoc-incoming-emails-dev",
    Key: `emails/${params.messageId}`,
  });

  const response = await s3.send(command);
  const emailRaw = await response.Body?.transformToString();

  // Parse email (use a library like mailparser)
  return { emailRaw };
});
```

#### 5. Logs (`sprkzdoc-logs-dev`)

**Purpose:** ALB and application logs

**Features:**
- ❌ No versioning
- ✅ Lifecycle policy (IA after 30 days, Glacier after 90 days, delete after 365 days)

#### 6. FormMan (`sprkzdoc-formman-dev`)

**Purpose:** FormMan application storage

**Usage:** Similar to static assets bucket

---

## 🔐 Secrets Manager

### Available Secrets

| Secret Name | Purpose | Contents |
|-------------|---------|----------|
| `dev/sprkzdoc/rds/mysql/master` | RDS credentials | `username`, `password`, `host`, `port`, `dbname` |
| `dev/sprkzdoc/elasticache/valkey/auth` | Redis auth token | `token` |
| `dev/sprkzdoc/elasticache/valkey/config` | Redis config | `endpoint`, `port` |

### Accessing Secrets in ECS

Reference secrets in your `deploy.sh` task definition:

```json
{
  "secrets": [
    {
      "name": "DB_PASSWORD",
      "valueFrom": "arn:aws:secretsmanager:us-west-2:ACCOUNT_ID:secret:dev/sprkzdoc/rds/mysql/master:password::"
    },
    {
      "name": "REDIS_AUTH_TOKEN",
      "valueFrom": "arn:aws:secretsmanager:us-west-2:ACCOUNT_ID:secret:dev/sprkzdoc/elasticache/valkey/auth:token::"
    }
  ]
}
```

### Accessing Secrets via AWS SDK

```typescript
import { SecretsManagerClient, GetSecretValueCommand } from "@aws-sdk/client-secrets-manager";

const secretsManager = new SecretsManagerClient({ region: "us-west-2" });

async function getSecret(secretName: string): Promise<any> {
  const command = new GetSecretValueCommand({ SecretId: secretName });
  const response = await secretsManager.send(command);
  return JSON.parse(response.SecretString!);
}

// Use at startup
const dbCredentials = await getSecret("dev/sprkzdoc/rds/mysql/master");
process.env.DB_PASSWORD = dbCredentials.password;
```

---

## 📊 Monitoring

### CloudWatch Log Groups

- ECS Containers: `/ecs/sprkzdoc-application-dev`
- CloudTrail: `/aws/cloudtrail/sprkzdoc-dev`
- SES: `/aws/ses/sprkzdoc-dev`
- RDS: `/aws/rds/instance/sprkzdoc-mysql-dev`
- ElastiCache Slow Log: `/aws/elasticache/sprkzdoc-valkey-dev/slow-log`
- ElastiCache Engine Log: `/aws/elasticache/sprkzdoc-valkey-dev/engine-log`

### Viewing Logs

```bash
# View ECS logs
aws logs tail /ecs/sprkzdoc-application-dev --follow

# View RDS logs
aws logs tail /aws/rds/instance/sprkzdoc-mysql-dev --follow

# View Redis slow queries
aws logs tail /aws/elasticache/sprkzdoc-valkey-dev/slow-log --follow
```

---

## 🚀 Complete Example Application

Here's a complete example API using all infrastructure resources:

```typescript
import { Elysia } from "elysia";
import { openapi } from "@elysiajs/openapi";
import { SQL } from "bun";
import Redis from "ioredis";
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";

// Configuration
const VERSION = process.env.VERSION || "1.0.0";
const PORT = parseInt(process.env.PORT || "3000");

// Initialize Database
const db = new SQL({
  hostname: process.env.DB_HOST!,
  port: parseInt(process.env.DB_PORT || "3306"),
  username: process.env.DB_USER!,
  password: process.env.DB_PASSWORD!,
  database: process.env.DB_NAME!,
});

// Initialize Redis
const redis = new Redis({
  host: process.env.REDIS_HOST!,
  port: parseInt(process.env.REDIS_PORT || "6379"),
  password: process.env.REDIS_AUTH_TOKEN,
});

// Initialize S3
const s3 = new S3Client({ region: "us-west-2" });

// Initialize database schema
await db`
  CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )
`;

const app = new Elysia()
  .use(openapi({
    documentation: {
      info: {
        title: "My API with Full Infrastructure",
        version: VERSION,
        description: "API using RDS, Redis, and S3"
      },
      tags: [
        { name: "Users", description: "User management with database" },
        { name: "Files", description: "File storage with S3" },
        { name: "System", description: "Health and diagnostics" }
      ]
    }
  }))

  // Health check with all services
  .get("/health", async () => {
    try {
      // Check database
      await db`SELECT 1`;

      // Check Redis
      await redis.ping();

      return {
        status: "healthy",
        version: VERSION,
        services: {
          database: "connected",
          cache: "connected",
          storage: "available"
        },
        timestamp: new Date().toISOString()
      };
    } catch (error: any) {
      return {
        status: "unhealthy",
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }, {
    detail: {
      tags: ['System'],
      summary: 'Health check',
      description: 'Check health of all infrastructure services'
    }
  })

  // User endpoints with database and cache
  .get("/api/users", async () => {
    // Try cache
    const cached = await redis.get("users:all");
    if (cached) {
      return { users: JSON.parse(cached), cached: true };
    }

    // Fetch from database
    const users = await db`SELECT * FROM users`;
    const result = Array.from(users);

    // Store in cache
    await redis.setex("users:all", 300, JSON.stringify(result));

    return { users: result, cached: false };
  }, {
    detail: {
      tags: ['Users'],
      summary: 'List users',
      description: 'Get all users (cached for 5 minutes)'
    }
  })

  .post("/api/users", async ({ body }) => {
    const { name, email } = body as any;

    await db`INSERT INTO users (name, email) VALUES (${name}, ${email})`;

    // Invalidate cache
    await redis.del("users:all");

    return { success: true, name, email };
  }, {
    detail: {
      tags: ['Users'],
      summary: 'Create user',
      description: 'Create a new user and invalidate cache'
    }
  })

  // File upload to S3
  .post("/api/upload", async ({ body }) => {
    const { filename, content } = body as any;

    const command = new PutObjectCommand({
      Bucket: "sprkzdoc-private-dev",
      Key: `uploads/${Date.now()}-${filename}`,
      Body: Buffer.from(content, "base64"),
    });

    await s3.send(command);

    return { success: true, filename };
  }, {
    detail: {
      tags: ['Files'],
      summary: 'Upload file',
      description: 'Upload file to S3 private bucket'
    }
  })

  .listen(PORT);

console.log(`🦊 Elysia running at http://localhost:${PORT}`);
console.log(`📚 Docs: http://localhost:${PORT}/openapi`);
console.log(`✅ Database connected: ${process.env.DB_HOST}`);
console.log(`✅ Redis connected: ${process.env.REDIS_HOST}`);
```

---

## 💰 Cost Considerations

**Monthly costs (dev environment, 24/7 operation):**
- RDS MySQL (db.t3.micro): ~$15
- ElastiCache (cache.t4g.small): ~$25
- S3 Storage (first 50GB): ~$1-5
- Data Transfer: ~$5-10
- Secrets Manager: ~$2
- **Total: ~$50-60/month**

**Cost optimization tips:**
- Use scheduled auto-scaling to stop ECS tasks during off-hours
- Enable S3 Intelligent-Tiering for infrequently accessed data
- Use RDS snapshots and delete the instance when not needed (dev only)
- Consider Aurora Serverless for variable workloads

---

## 🔗 Related Documentation

- Main infrastructure repo: `/home/shawnstorie/infra.sprkzdoc.com`
- Terraform outputs: Run `tofu output` in infra repo
- AWS Console: [https://console.aws.amazon.com](https://console.aws.amazon.com)

---

## 📚 Package Dependencies

To use all infrastructure features, install:

```bash
# Redis client
bun add ioredis

# AWS SDK
bun add @aws-sdk/client-s3 @aws-sdk/client-secrets-manager @aws-sdk/s3-request-presigner

# MySQL is built into Bun - no package needed!
```

## Next Steps

1. Review the infrastructure outputs: `cd ../infra.sprkzdoc.com && tofu output`
2. Get database credentials: `aws secretsmanager get-secret-value --secret-id dev/sprkzdoc/rds/mysql/master`
3. Update your `deploy.sh` with the correct endpoints and secret ARNs
4. Add environment variables to your ECS task definition
5. Test connectivity to each service using the health check endpoint

---

**Note:** This infrastructure is currently deployed in the `dev` environment. For production deployments, ensure you enable deletion protection, increase backup retention, and enable WAF on CloudFront.
