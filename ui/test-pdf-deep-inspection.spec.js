import { test, expect } from '@playwright/test';

test('Deep inspection of PDF viewer behavior', async ({ page }) => {
  // Enable console logging
  page.on('console', msg => console.log('BROWSER:', msg.text()));

  // Navigate to the deployed UI
  await page.goto('https://sourdough.ui.dev.sprkzdoc.com');

  // Wait for the page to load
  await page.waitForLoadState('networkidle');

  // Wait for PDF list to load
  await page.waitForSelector('.pdf-card', { timeout: 10000 });

  // Get all PDF cards
  const pdfCards = await page.locator('.pdf-card').all();

  if (pdfCards.length < 2) {
    console.log('Not enough PDFs to test. Need at least 2 PDFs uploaded.');
    test.skip();
    return;
  }

  // Click the first PDF
  console.log('\n=== CLICKING FIRST PDF ===');
  await pdfCards[0].click();

  // Wait for PDF viewer to appear
  await page.waitForSelector('pdf-viewer', { timeout: 10000 });

  // Wait for PDF to fully load
  await page.waitForTimeout(5000);

  // Inspect the PDF viewer deeply
  const firstPdfInfo = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    if (!viewer) return null;

    // Look for canvas, iframe, or other rendering elements
    const canvases = viewer.querySelectorAll('canvas');
    const iframes = viewer.querySelectorAll('iframe');
    const images = viewer.querySelectorAll('img');

    return {
      url: viewer.getAttribute('pdf-url'),
      canvasCount: canvases.length,
      iframeCount: iframes.length,
      imageCount: images.length,
      allElements: Array.from(viewer.querySelectorAll('*')).map(el => el.tagName).slice(0, 50),
      // Try to get some unique identifier from the rendered content
      firstCanvasData: canvases.length > 0 ? canvases[0].toDataURL().substring(0, 100) : null,
    };
  });

  console.log('First PDF rendering info:');
  console.log(JSON.stringify(firstPdfInfo, null, 2));

  // Take full page screenshot
  await page.screenshot({ path: 'deep-first.png', fullPage: true });

  // Click the second PDF
  console.log('\n=== CLICKING SECOND PDF ===');
  await pdfCards[1].click();

  // Wait for update
  await page.waitForTimeout(5000);

  // Inspect again
  const secondPdfInfo = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    if (!viewer) return null;

    const canvases = viewer.querySelectorAll('canvas');
    const iframes = viewer.querySelectorAll('iframe');
    const images = viewer.querySelectorAll('img');

    return {
      url: viewer.getAttribute('pdf-url'),
      canvasCount: canvases.length,
      iframeCount: iframes.length,
      imageCount: images.length,
      allElements: Array.from(viewer.querySelectorAll('*')).map(el => el.tagName).slice(0, 50),
      firstCanvasData: canvases.length > 0 ? canvases[0].toDataURL().substring(0, 100) : null,
    };
  });

  console.log('Second PDF rendering info:');
  console.log(JSON.stringify(secondPdfInfo, null, 2));

  // Take full page screenshot
  await page.screenshot({ path: 'deep-second.png', fullPage: true });

  console.log('\n=== COMPARISON ===');
  console.log('URL changed:', firstPdfInfo.url !== secondPdfInfo.url);
  console.log('Canvas data changed:', firstPdfInfo.firstCanvasData !== secondPdfInfo.firstCanvasData);
  console.log('Canvas count same:', firstPdfInfo.canvasCount === secondPdfInfo.canvasCount);

  // The real test: did the rendered canvas content change?
  if (firstPdfInfo.firstCanvasData && secondPdfInfo.firstCanvasData) {
    const canvasChanged = firstPdfInfo.firstCanvasData !== secondPdfInfo.firstCanvasData;
    console.log('PDF actually rendered differently:', canvasChanged);

    if (!canvasChanged) {
      console.log('\n❌ BUG CONFIRMED: Canvas shows same content despite URL change');
      console.log('This means the web component is not responding to attribute changes');
    } else {
      console.log('\n✅ SUCCESS: PDF is rendering correctly');
    }

    expect(canvasChanged).toBe(true);
  } else {
    console.log('Could not verify canvas rendering');
  }
});
