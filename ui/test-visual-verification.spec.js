import { test, expect } from '@playwright/test';

test('Visual verification that PDF viewer updates', async ({ page }) => {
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

  console.log(`\nTesting PDF viewer with ${pdfCards.length} PDFs\n`);

  // Get the filenames of the first two PDFs
  const firstPdfName = await pdfCards[0].locator('.pdf-filename').textContent();
  const secondPdfName = await pdfCards[1].locator('.pdf-filename').textContent();

  console.log('PDF 1:', firstPdfName);
  console.log('PDF 2:', secondPdfName);

  // Click the first PDF
  console.log('\n=== Clicking first PDF ===');
  await pdfCards[0].click();

  // Wait for PDF viewer to appear
  await page.waitForSelector('pdf-viewer', { timeout: 10000 });

  // Wait for viewer to fully load
  await page.waitForTimeout(4000);

  // Verify first PDF is displayed
  const firstViewerTitle = await page.locator('.viewer-header h2').textContent();
  console.log('Viewer shows:', firstViewerTitle);

  // Take screenshot of first PDF
  await page.screenshot({ path: 'visual-test-pdf1.png', fullPage: false });

  // Get some visual characteristics of the first PDF
  const firstPdfContent = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    return {
      hasContent: viewer && viewer.innerHTML && viewer.innerHTML.length > 0,
      innerHTMLLength: viewer ? viewer.innerHTML.length : 0,
      innerHTMLSnapshot: viewer ? viewer.innerHTML.substring(0, 500) : ''
    };
  });

  console.log('First PDF content length:', firstPdfContent.innerHTMLLength);

  // Click the second PDF
  console.log('\n=== Clicking second PDF ===');
  await pdfCards[1].click();

  // Wait for the viewer to update (the fix should cause unmount/remount)
  await page.waitForTimeout(4000);

  // Verify second PDF is displayed
  const secondViewerTitle = await page.locator('.viewer-header h2').textContent();
  console.log('Viewer shows:', secondViewerTitle);

  // Take screenshot of second PDF
  await page.screenshot({ path: 'visual-test-pdf2.png', fullPage: false });

  // Get visual characteristics of the second PDF
  const secondPdfContent = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    return {
      hasContent: viewer && viewer.innerHTML && viewer.innerHTML.length > 0,
      innerHTMLLength: viewer ? viewer.innerHTML.length : 0,
      innerHTMLSnapshot: viewer ? viewer.innerHTML.substring(0, 500) : ''
    };
  });

  console.log('Second PDF content length:', secondPdfContent.innerHTMLLength);

  // Check if content actually changed
  const contentChanged = firstPdfContent.innerHTMLSnapshot !== secondPdfContent.innerHTMLSnapshot;
  console.log('\n=== RESULT ===');
  console.log('Title changed:', firstViewerTitle !== secondViewerTitle);
  console.log('Content changed:', contentChanged);

  if (contentChanged) {
    console.log('✓ SUCCESS: PDF viewer content is updating correctly!');
  } else {
    console.log('✗ FAILED: PDF viewer content is NOT updating (still showing first PDF)');
    console.log('\nFirst PDF innerHTML:', firstPdfContent.innerHTMLSnapshot);
    console.log('\nSecond PDF innerHTML:', secondPdfContent.innerHTMLSnapshot);
  }

  // Assert both title and content changed
  expect(firstViewerTitle).not.toBe(secondViewerTitle);
  expect(contentChanged).toBe(true);
});
