import { test, expect } from '@playwright/test';

test('PDF viewer detailed inspection', async ({ page }) => {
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

  console.log(`\nFound ${pdfCards.length} PDFs to test with\n`);

  // Click the first PDF
  console.log('=== CLICKING FIRST PDF ===');
  await pdfCards[0].click();

  // Wait for PDF viewer to appear
  await page.waitForSelector('pdf-viewer', { timeout: 10000 });

  // Wait for PDF to load
  await page.waitForTimeout(3000);

  // Get all attributes and properties of pdf-viewer after first click
  const firstViewerInfo = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    if (!viewer) return null;

    return {
      attributes: {
        'pdf-url': viewer.getAttribute('pdf-url'),
        'show-thumbnails': viewer.getAttribute('show-thumbnails'),
        'show-toolbar': viewer.getAttribute('show-toolbar'),
        'zoom-percent': viewer.getAttribute('zoom-percent'),
        'key': viewer.getAttribute('key'),
      },
      innerHTML: viewer.innerHTML ? viewer.innerHTML.substring(0, 200) : 'empty',
      shadowRoot: viewer.shadowRoot ? 'exists' : 'null',
      children: viewer.children.length,
    };
  });

  console.log('First PDF viewer state:');
  console.log(JSON.stringify(firstViewerInfo, null, 2));

  // Take screenshot of first PDF
  await page.screenshot({ path: 'pdf-first.png', fullPage: true });

  // Click the second PDF
  console.log('\n=== CLICKING SECOND PDF ===');
  await pdfCards[1].click();

  // Wait for potential update
  await page.waitForTimeout(3000);

  // Get all attributes and properties of pdf-viewer after second click
  const secondViewerInfo = await page.evaluate(() => {
    const viewer = document.querySelector('pdf-viewer');
    if (!viewer) return null;

    return {
      attributes: {
        'pdf-url': viewer.getAttribute('pdf-url'),
        'show-thumbnails': viewer.getAttribute('show-thumbnails'),
        'show-toolbar': viewer.getAttribute('show-toolbar'),
        'zoom-percent': viewer.getAttribute('zoom-percent'),
        'key': viewer.getAttribute('key'),
      },
      innerHTML: viewer.innerHTML ? viewer.innerHTML.substring(0, 200) : 'empty',
      shadowRoot: viewer.shadowRoot ? 'exists' : 'null',
      children: viewer.children.length,
    };
  });

  console.log('Second PDF viewer state:');
  console.log(JSON.stringify(secondViewerInfo, null, 2));

  // Take screenshot of second PDF
  await page.screenshot({ path: 'pdf-second.png', fullPage: true });

  // Compare the states
  console.log('\n=== COMPARISON ===');
  console.log('pdf-url changed:', firstViewerInfo.attributes['pdf-url'] !== secondViewerInfo.attributes['pdf-url']);
  console.log('key attribute changed:', firstViewerInfo.attributes.key !== secondViewerInfo.attributes.key);
  console.log('innerHTML changed:', firstViewerInfo.innerHTML !== secondViewerInfo.innerHTML);

  // Check if the web component is actually updating
  if (firstViewerInfo.attributes['pdf-url'] !== secondViewerInfo.attributes['pdf-url']) {
    console.log('✓ pdf-url attribute is updating');
  } else {
    console.log('✗ pdf-url attribute is NOT updating (this is the bug!)');
  }

  // Check if React is remounting the component
  if (firstViewerInfo.attributes.key !== secondViewerInfo.attributes.key) {
    console.log('✓ React key is changing (component should remount)');
  } else {
    console.log('✗ React key is NOT changing (component not remounting)');
  }
});
