# PDF Viewer Integration

## Overview
Integrated the custom `<pdf-viewer>` web component from `https://viewer.dev.sprkzdoc.com` into the Sourdough UI to display PDFs inline.

## Changes Made

### 1. HTML Head (`index.html`)
Added the required CSS and JavaScript for the pdf-viewer component:
```html
<link rel="stylesheet" href="https://viewer.dev.sprkzdoc.com/pdf-viewer.css" />
<!--<script src="https://viewer.dev.sprkzdoc.com/pdf-viewer.iife.js" defer></script>-->
<script src="httpssprkzdoc.com/pdf-viewer.iife.js" defer></script>
```

### 2. React State (`App.jsx`)
Added new state variables:
- `selectedPdf` - Tracks which PDF is currently selected
- `pdfUrl` - Stores the presigned S3 URL for the viewer

### 3. PDF Selection Logic (`App.jsx`)
Created `selectPDF()` function that:
- Sets the selected PDF
- Fetches the presigned download URL from the API
- Sets the URL for the pdf-viewer component

### 4. UI Updates (`App.jsx`)
- Made PDF cards clickable to select and view PDFs
- Added visual indicator (highlighted background) for selected PDF
- Prevented action buttons from triggering selection
- Added PDF viewer section that appears when a PDF is selected

### 5. PDF Viewer Component (`App.jsx`)
Added viewer section with:
```jsx
<pdf-viewer
  pdf-url={pdfUrl}
  show-thumbnails="true"
  show-toolbar="true"
  zoom-percent="100"
></pdf-viewer>
```

### 6. Styling (`App.css`)
Added styles for:
- `.pdf-card.selected` - Highlighted selected PDF
- `.pdf-viewer-section` - Viewer container
- `.viewer-header` - Header with filename and close button
- `.viewer-container` - 800px height container for the viewer
- Responsive styles for mobile

## Features

### PDF Selection
- Click any PDF in the list to view it
- Selected PDF gets highlighted background
- Download and Delete buttons still work independently

### PDF Viewer
- Displays full PDF with thumbnails sidebar
- Includes zoom controls and toolbar
- Shows current filename in header
- Close button to hide viewer
- 800px height (600px on mobile)

### User Flow
1. User uploads or views existing PDFs
2. User clicks on a PDF card
3. PDF gets highlighted
4. Viewer section appears below the list
5. PDF loads in the viewer via presigned S3 URL
6. User can close viewer or select different PDF

## Technical Details

### PDF URL Handling
- PDFs are loaded via presigned S3 URLs (1 hour expiry)
- URL is fetched from `/api/pdfs/:id` endpoint
- Viewer accepts the URL via `pdf-url` attribute

### Component Integration
- Uses custom web component `<pdf-viewer>`
- No build-time configuration needed
- Loaded via CDN (IIFE bundle)
- Styles isolated via custom element shadow DOM

### Performance
- Viewer library: ~2.7MB (minified)
- Styles: ~59KB
- Loaded once per page load
- PDFs streamed from S3, not loaded entirely upfront

## Testing Results

Playwright tests confirm:
```
✓ 1. Page loaded
✓ 2. PDF uploaded  
✓ 3. PDFs in list: working
✓ 4. PDF clicked: selection working
✓ 5. Viewer section: VISIBLE
✓ 6. PDF viewer element: PRESENT
✓ 7. Selected highlight: YES
✓ 8. PDF URL: SET

SUCCESS: PDF viewer is working!
```

## Browser Compatibility

The pdf-viewer component supports:
- Chrome/Edge (latest)
- Firefox (latest)
- Safari (latest)
- Mobile browsers

## Configuration Options Used

- `pdf-url` - Required. URL of the PDF to display
- `show-thumbnails="true"` - Show thumbnail sidebar
- `show-toolbar="true"` - Show zoom/navigation toolbar
- `zoom-percent="100"` - Initial zoom level

## Additional Options Available

Not currently used, but available:
- `show-zoom-controls` - Toggle zoom buttons
- `show-photon-erx-button` - FormForge specific
- `show-learn-button` - FormForge specific
- `show-fill-button` - FormForge specific
- `user-id`, `user-name`, `user-email`, `user-role` - User context

## Demo

Live demo available at:
- **UI**: https://sourdough.ui.dev.sprkzdoc.com
- **Viewer Demo**: https://viewer.demo.dev.sprkzdoc.com

## Files Modified

1. `/home/cnewey/development/sourdough/ui/index.html`
   - Added pdf-viewer CSS and JS

2. `/home/cnewey/development/sourdough/ui/src/App.jsx`
   - Added selectedPdf and pdfUrl state
   - Added selectPDF() function
   - Made PDF cards clickable
   - Added viewer section

3. `/home/cnewey/development/sourdough/ui/src/App.css`
   - Added .pdf-card.selected styles
   - Added .pdf-viewer-section styles
   - Added .viewer-header and .viewer-container styles
   - Added responsive styles

## Deployment

Deployed via standard deployment process:
```bash
./deploy.sh
```

Task definition revision: 3
Container: sourdough-ui:v0.1.0
Status: Running and healthy

## Next Steps (Optional Enhancements)

Future improvements could include:
- Auto-select first PDF when list loads
- Keyboard navigation (arrow keys)
- Fullscreen mode
- Remember last viewed PDF
- Multiple PDFs in tabs
- Annotation support (if viewer supports it)
- Print button
- Share button
