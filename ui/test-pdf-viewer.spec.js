import { test, expect } from '@playwright/test';

test('PDF viewer should update when clicking different PDFs', async ({ page }) => {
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

  console.log(`Found ${pdfCards.length} PDFs to test with`);

  // Click the first PDF
  await pdfCards[0].click();

  // Wait for PDF viewer to appear
  await page.waitForSelector('pdf-viewer', { timeout: 10000 });

  // Get the first PDF's details
  const firstPdfTitle = await page.locator('.viewer-header h2').textContent();
  const firstPdfUrl = await page.locator('pdf-viewer').getAttribute('pdf-url');

  console.log('First PDF selected:');
  console.log('  Title:', firstPdfTitle);
  console.log('  URL:', firstPdfUrl ? firstPdfUrl.substring(0, 100) + '...' : 'null');

  // Wait a moment for viewer to fully load
  await page.waitForTimeout(2000);

  // Click the second PDF
  await pdfCards[1].click();

  // Wait for title to update
  await page.waitForTimeout(1000);

  // Get the second PDF's details
  const secondPdfTitle = await page.locator('.viewer-header h2').textContent();
  const secondPdfUrl = await page.locator('pdf-viewer').getAttribute('pdf-url');

  console.log('Second PDF selected:');
  console.log('  Title:', secondPdfTitle);
  console.log('  URL:', secondPdfUrl ? secondPdfUrl.substring(0, 100) + '...' : 'null');

  // Check if title changed
  console.log('Title changed:', firstPdfTitle !== secondPdfTitle);

  // Check if URL changed
  console.log('URL changed:', firstPdfUrl !== secondPdfUrl);

  // The bug: title changes but URL might not change
  expect(firstPdfTitle).not.toBe(secondPdfTitle);
  expect(firstPdfUrl).not.toBe(secondPdfUrl);

  // Take a screenshot
  await page.screenshot({ path: 'pdf-viewer-bug.png', fullPage: true });

  console.log('Screenshot saved as pdf-viewer-bug.png');
});
