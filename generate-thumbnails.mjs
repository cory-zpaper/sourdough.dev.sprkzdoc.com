import { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { pdf } from "pdf-to-img";
import sharp from "sharp";

const AWS_REGION = "us-west-2";
const S3_BUCKET_NAME = "sourdough-pdfs-dev";

const s3Client = new S3Client({ region: AWS_REGION });

async function generateThumbnail(pdfBuffer, id) {
  try {
    console.log(`🖼️  Generating thumbnail for ${id}...`);

    // Convert first page of PDF to image
    const document = await pdf(pdfBuffer, { scale: 2.0 });
    const firstPage = await document.next();

    if (firstPage.done || !firstPage.value) {
      throw new Error("Could not extract first page from PDF");
    }

    // Resize to thumbnail size (300px wide, maintain aspect ratio)
    const thumbnailBuffer = await sharp(firstPage.value)
      .resize(300, null, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();

    // Upload thumbnail to S3
    const thumbnailKey = `thumbnails/${id}.jpg`;
    const uploadCommand = new PutObjectCommand({
      Bucket: S3_BUCKET_NAME,
      Key: thumbnailKey,
      Body: thumbnailBuffer,
      ContentType: "image/jpeg",
    });

    await s3Client.send(uploadCommand);
    console.log(`✅ Thumbnail generated: ${thumbnailKey}`);
    return true;
  } catch (error) {
    console.error(`❌ Error generating thumbnail for ${id}:`, error.message);
    return false;
  }
}

async function generateAllThumbnails() {
  console.log("📦 Finding all PDFs in S3...\n");

  try {
    const listCommand = new ListObjectsV2Command({
      Bucket: S3_BUCKET_NAME,
      Prefix: "pdfs/",
    });

    const response = await s3Client.send(listCommand);

    if (!response.Contents || response.Contents.length === 0) {
      console.log("📭 No PDFs found in S3");
      return;
    }

    const pdfFiles = response.Contents.filter(obj => obj.Key && obj.Key.endsWith('.pdf'));
    console.log(`Found ${pdfFiles.length} PDF(s)\n`);

    let successCount = 0;
    let failCount = 0;

    for (const object of pdfFiles) {
      if (!object.Key) continue;

      // Extract ID from S3 key (format: pdfs/pdf_<uuid>.pdf)
      const id = object.Key.replace('pdfs/', '').replace('.pdf', '');

      try {
        // Download PDF
        const getCommand = new GetObjectCommand({
          Bucket: S3_BUCKET_NAME,
          Key: object.Key,
        });

        const response = await s3Client.send(getCommand);
        const pdfBuffer = Buffer.from(await response.Body.transformToByteArray());

        // Generate thumbnail
        const success = await generateThumbnail(pdfBuffer, id);
        if (success) {
          successCount++;
        } else {
          failCount++;
        }
      } catch (error) {
        console.error(`⚠️  Failed to process ${object.Key}:`, error.message);
        failCount++;
      }
    }

    console.log(`\n✨ Complete!`);
    console.log(`✅ Success: ${successCount}`);
    console.log(`❌ Failed: ${failCount}`);
  } catch (error) {
    console.error("❌ Error:", error);
  }
}

generateAllThumbnails();
