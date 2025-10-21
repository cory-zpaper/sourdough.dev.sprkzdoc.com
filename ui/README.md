# PDF API Test Bed

A React-based test bed for the Sourdough PDF API. This application allows you to upload, list, download, and delete PDFs stored in S3 via the API.

## Features

- **List PDFs**: Displays all PDFs stored in the system with metadata (filename, size, upload date)
- **Drag & Drop Upload**: Drag PDF files directly onto the upload zone
- **File Selection Upload**: Click to browse and select PDF files
- **Download PDFs**: Get presigned S3 URLs to download PDFs
- **Delete PDFs**: Remove PDFs from S3 storage
- **Real-time Updates**: Auto-refresh list after uploads/deletes
- **Error Handling**: User-friendly error messages

## Prerequisites

- Node.js (v18 or higher recommended)
- The Sourdough API running on `http://localhost:3000`

## Setup

1. Install dependencies:
```bash
npm install
```

2. Make sure the API server is running:
```bash
cd /home/cnewey/development/sourdough
bun run dev
# or
npm start
```

## Development

Start the development server:

```bash
npm run dev
```

The app will be available at `http://localhost:5173` (Vite's default port).

The development server is configured to proxy API requests to `http://localhost:3000`.

## API Endpoints Used

- `GET /api/pdfs` - List all PDFs
- `POST /api/pdfs` - Upload a PDF (multipart/form-data)
- `GET /api/pdfs/:id` - Get PDF details with download URL
- `DELETE /api/pdfs/:id` - Delete a PDF

## Project Structure

```
ui/
├── src/
│   ├── App.jsx          # Main application component
│   ├── App.css          # Application styles
│   ├── main.jsx         # React entry point
│   └── index.css        # Global styles
├── vite.config.js       # Vite configuration (includes proxy)
├── package.json         # Dependencies
└── README.md           # This file
```

## Building for Production

```bash
npm run build
```

The built files will be in the `dist/` directory.

## Deployment to AWS ECS

The UI is containerized and can be deployed to AWS ECS using the included deployment script.

### Prerequisites

- AWS CLI configured with appropriate credentials
- Docker installed and running
- ECR repository created: `sourdough-ui`
- ECS cluster created: `sprkzdoc-cluster-dev`
- ECS service created: `sourdough-ui-service`
- ALB configured with target group pointing to port 80
- CloudWatch log group: `/ecs/sourdough-ui`
- IAM roles configured (see deploy.sh)
- DNS configured: `sourdough.ui.dev.sprkzdoc.com` → ALB

### Deployment Steps

1. Update configuration in `deploy.sh` if needed (lines 9-31)

2. Run the deployment script:
```bash
./deploy.sh
```

The script will:
- Build the Docker image (multi-stage build with nginx)
- Push to ECR
- Register new ECS task definition
- Update the ECS service with rolling deployment
- Test the deployment

### Docker Configuration

The UI uses a multi-stage Dockerfile:
- **Stage 1**: Builds the React app using Node.js
- **Stage 2**: Serves static files using nginx

The nginx configuration:
- Serves the built React app on port 80
- Handles React Router (SPA routing)
- Includes gzip compression
- Caches static assets for 1 year
- Provides `/health` endpoint for ALB health checks
- Security headers included

### Environment Variables

The UI connects to the API using environment variables:
- **Development**: Uses Vite proxy to `localhost:3000`
- **Production**: Uses `VITE_API_URL=https://sourdough.dev.sprkzdoc.com`

Environment variables are set in:
- `.env.development` - Local development
- `.env.production` - Production build

### Deployment URL

After deployment, the UI will be available at:
- **Production**: https://sourdough.ui.dev.sprkzdoc.com

## Usage

1. **Upload a PDF**:
   - Drag a PDF file onto the drop zone, or
   - Click "Choose File" to select a PDF from your computer

2. **View PDFs**:
   - All uploaded PDFs are displayed in a grid below the upload area
   - Each card shows the filename, file size, upload date, and PDF ID

3. **Download a PDF**:
   - Click the "Download" button on any PDF card
   - The PDF will open in a new tab using a presigned S3 URL

4. **Delete a PDF**:
   - Click the "Delete" button on any PDF card
   - Confirm the deletion in the popup dialog

5. **Refresh the List**:
   - Click the "Refresh" button at the top of the PDF list

## Troubleshooting

**API Connection Issues**:
- Ensure the API server is running on port 3000
- Check the browser console for CORS errors
- Verify the proxy configuration in `vite.config.js`

**Upload Failures**:
- Only PDF files are accepted
- Check that your S3 bucket is configured correctly
- Verify AWS credentials are set in the API server

**Download Issues**:
- Presigned URLs expire after 1 hour
- Check S3 bucket permissions
- Ensure the PDF still exists in S3

## Technologies Used

- **React 18** - UI framework
- **Vite** - Build tool and dev server
- **CSS3** - Styling (no external UI libraries)
- **Fetch API** - HTTP requests
