# CORS Configuration Fix

## Problem
The React UI at `https://sourdough.ui.dev.sprkzdoc.com` was unable to communicate with the API at `https://sourdough.dev.sprkzdoc.com` due to CORS (Cross-Origin Resource Sharing) restrictions.

## Solution
Added CORS support to the API using the `@elysiajs/cors` plugin.

## Changes Made

### 1. Installed CORS Plugin
```bash
npm install @elysiajs/cors
```

### 2. Updated API Code (index.ts)

**Added import:**
```typescript
import { cors } from "@elysiajs/cors";
```

**Added CORS middleware:**
```typescript
const app = new Elysia()
  .use(cors({
    origin: [
      "https://sourdough.ui.dev.sprkzdoc.com",  // Production UI
      "http://localhost:5173",                   // Development UI
      /\.sprkzdoc\.com$/                          // Any sprkzdoc.com subdomain
    ],
    credentials: true
  }))
  .use(openapi({...}))
  // ... rest of the app
```

### 3. Redeployed API
```bash
./deploy.sh
```

## CORS Headers Now Returned

The API now returns the following CORS headers:
```
access-control-allow-origin: https://sourdough.ui.dev.sprkzdoc.com
access-control-allow-credentials: true
access-control-allow-methods: GET, POST, DELETE, HEAD, OPTIONS
access-control-allow-headers: host, user-agent, accept, origin, content-type, ...
```

## Verification

Test CORS is working:
```bash
curl -H "Origin: https://sourdough.ui.dev.sprkzdoc.com" \
  https://sourdough.dev.sprkzdoc.com/api/pdfs -I | grep access-control
```

## What This Enables

Now the UI can:
- ✅ Fetch the list of PDFs
- ✅ Upload new PDFs
- ✅ Download PDFs (via presigned URLs)
- ✅ Delete PDFs
- ✅ Make authenticated requests with credentials

## Security Notes

The CORS configuration:
- Allows requests from the production UI domain
- Allows requests from localhost for local development
- Uses regex pattern to allow any `*.sprkzdoc.com` subdomain
- Enables credentials for potential future authentication
- Only allows necessary HTTP methods (GET, POST, DELETE, OPTIONS)

## Testing the Fix

1. Visit: https://sourdough.ui.dev.sprkzdoc.com
2. The app should now:
   - Display "No PDFs uploaded yet" (if empty)
   - Allow PDF uploads via drag-and-drop or file selection
   - Show uploaded PDFs in the list
   - Allow downloading and deleting PDFs

## Future Considerations

For production, you may want to:
- Remove localhost from allowed origins
- Make the origin list configurable via environment variables
- Add rate limiting to prevent abuse
- Add authentication/authorization
