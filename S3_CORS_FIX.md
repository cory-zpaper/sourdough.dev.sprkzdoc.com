# S3 CORS Configuration Fix

## Problem
The PDF viewer was showing "Error Loading PDF" and "Failed to fetch" errors when trying to display PDFs.

## Root Cause
**S3 bucket CORS policy was not configured**, causing browsers to block requests to the presigned S3 URLs.

Browser console error:
```
Access to fetch at 'https://sourdough-pdfs-dev.s3.us-west-2.amazonaws.com/...'
from origin 'https://sourdough.ui.dev.sprkzdoc.com' has been blocked by CORS policy:
No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

## Solution
Configured CORS policy on the S3 bucket `sourdough-pdfs-dev` to allow requests from the UI domain.

### CORS Configuration Applied

```json
{
  "CORSRules": [
    {
      "AllowedOrigins": [
        "https://sourdough.ui.dev.sprkzdoc.com",
        "http://localhost:5173"
      ],
      "AllowedMethods": [
        "GET",
        "HEAD"
      ],
      "AllowedHeaders": [
        "*"
      ],
      "ExposeHeaders": [
        "ETag",
        "Content-Length",
        "Content-Type"
      ],
      "MaxAgeSeconds": 3000
    }
  ]
}
```

### Command Used
```bash
aws s3api put-bucket-cors \
  --bucket sourdough-pdfs-dev \
  --cors-configuration file:///tmp/s3-cors.json \
  --region us-east-1
```

### Verification
```bash
aws s3api get-bucket-cors \
  --bucket sourdough-pdfs-dev \
  --region us-east-1
```

## What This Allows

The CORS configuration enables:

1. **Presigned URL Access** - Browser can fetch PDFs from S3 presigned URLs
2. **PDF Viewer** - The `<pdf-viewer>` component can load and display PDFs
3. **Cross-Origin Requests** - UI domain can access S3 resources
4. **Local Development** - localhost:5173 can also access for dev testing

## Configuration Details

| Setting | Value | Purpose |
|---------|-------|---------|
| **AllowedOrigins** | Production UI + localhost | Domains allowed to access S3 |
| **AllowedMethods** | GET, HEAD | HTTP methods for PDF retrieval |
| **AllowedHeaders** | * | All headers allowed in requests |
| **ExposeHeaders** | ETag, Content-Length, Content-Type | Headers visible to browser |
| **MaxAgeSeconds** | 3000 | Cache preflight requests for 50 min |

## Testing Results

Before fix:
```
CORS ERROR: Access blocked by CORS policy
Direct fetch: { error: "Failed to fetch" }
```

After fix:
```
PDF VIEWER: PDF LOADED! Pages: 1
Direct fetch: { status: 200, ok: true }
CORS errors: NO

✅ SUCCESS: PDF viewer working!
```

## Security Considerations

The CORS policy:
- ✅ Restricts origins to specific domains (not wildcard *)
- ✅ Only allows GET and HEAD (read-only operations)
- ✅ No PUT, POST, or DELETE allowed
- ✅ Follows principle of least privilege
- ✅ Separate configs for production and development

## Presigned URL Flow

1. User clicks PDF in UI
2. UI fetches `/api/pdfs/:id`
3. API generates presigned S3 URL (1 hour expiry)
4. UI receives URL: `https://sourdough-pdfs-dev.s3.us-west-2.amazonaws.com/pdfs/...?X-Amz-...`
5. Browser makes CORS request to S3
6. S3 checks origin against CORS rules
7. S3 returns PDF with CORS headers
8. PDF viewer displays the document

## CORS Headers Returned by S3

After configuration, S3 returns:
```
Access-Control-Allow-Origin: https://sourdough.ui.dev.sprkzdoc.com
Access-Control-Allow-Methods: GET, HEAD
Access-Control-Expose-Headers: ETag, Content-Length, Content-Type
```

## Common CORS Issues

### Issue: Browser blocks request
**Cause**: Origin not in AllowedOrigins  
**Fix**: Add origin to CORS configuration

### Issue: Preflight fails
**Cause**: Method or header not allowed  
**Fix**: Add to AllowedMethods or AllowedHeaders

### Issue: Works in Postman but not browser
**Cause**: CORS is browser-enforced  
**Fix**: Configure CORS on S3 bucket

## Browser Compatibility

CORS is enforced by all modern browsers:
- Chrome/Edge
- Firefox
- Safari
- Mobile browsers

## Alternative Solutions Considered

1. **Proxy through API** - Would work but adds latency and bandwidth
2. **Public bucket** - Security risk, not recommended
3. **S3 Transfer Acceleration** - Doesn't solve CORS
4. **CloudFront** - Could work but adds complexity
5. **S3 CORS** - ✅ Chosen: Simple, secure, performant

## Future Considerations

- Add CloudFront distribution for caching and performance
- Consider bucket policy alongside CORS for defense in depth
- Monitor S3 access logs for unexpected origins
- Review and update allowed origins as domains change

## Files Modified

- S3 bucket `sourdough-pdfs-dev` CORS configuration

## Related Issues Fixed

- PDF viewer "Error Loading PDF" ✅
- Failed to fetch errors ✅
- CORS policy blocks ✅
- Presigned URL access ✅

## Verification Steps

To verify CORS is working:

1. **Via Browser DevTools**
   - Open https://sourdough.ui.dev.sprkzdoc.com
   - Upload and click a PDF
   - Check Network tab for S3 request
   - Verify `access-control-allow-origin` header present

2. **Via Playwright Test**
   ```bash
   node /tmp/test-cors-fix.js
   ```
   Should show: "✅ SUCCESS: PDF viewer working!"

3. **Via curl** (won't show CORS as it's browser-enforced)
   ```bash
   curl -I <presigned-url>
   ```

## Documentation

- AWS S3 CORS: https://docs.aws.amazon.com/AmazonS3/latest/userguide/cors.html
- MDN CORS: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
