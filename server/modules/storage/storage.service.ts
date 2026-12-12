// ─────────────────────────────────────────────────────────────────────────────
// server/modules/storage/storage.service.ts
// S3-Compatible Object Storage Service (@aws-sdk/client-s3 + Local S3-Key Fallback)
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

export interface UploadResult {
  url: string;
  key: string;
  sizeBytes: number;
  mimeType: string;
  storageBackend: 's3-compatible-local' | 's3-cloud';
}

export class StorageService {
  private uploadsDir: string;
  private s3Client: S3Client | null = null;
  private s3Bucket: string;
  private s3PublicBaseUrl: string;

  constructor() {
    this.uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }

    this.s3Bucket = process.env.S3_BUCKET?.trim() || '';
    this.s3PublicBaseUrl = process.env.S3_PUBLIC_BASE_URL?.trim() || '';

    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    const endpoint = process.env.S3_ENDPOINT?.trim();
    const region = process.env.S3_REGION?.trim() || 'us-east-1';

    if (this.s3Bucket && accessKeyId && secretAccessKey) {
      this.s3Client = new S3Client({
        region,
        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    }
  }

  public isS3Configured(): boolean {
    return Boolean(this.s3Client && this.s3Bucket);
  }

  /**
   * Upload base64 or buffer media into S3-compatible object storage
   */
  public async uploadMedia(
    folder: string,
    fileData: string,
    originalName?: string
  ): Promise<UploadResult> {
    let mimeType = 'image/jpeg';
    let base64Clean = fileData;

    if (fileData.startsWith('data:')) {
      const match = fileData.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Clean = match[2];
      }
    }

    const extension =
      this.getExtensionFromMime(mimeType) || (originalName ? path.extname(originalName) : '.jpg');
    const randomHex = crypto.randomBytes(8).toString('hex');
    const filename = `${Date.now()}_${randomHex}${extension}`;
    const buffer = Buffer.from(base64Clean, 'base64');
    const cleanFolder = folder.replace(/^\/+|\/+$/g, '') || 'general';
    const s3Key = `fasaldost-storage/${cleanFolder}/${filename}`;

    // Upload to S3-compatible object storage when configured
    if (this.s3Client && this.s3Bucket) {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: this.s3Bucket,
          Key: s3Key,
          Body: buffer,
          ContentType: mimeType,
        })
      );

      const endpointBase = (
        this.s3PublicBaseUrl ||
        process.env.S3_ENDPOINT ||
        `https://${this.s3Bucket}.s3.amazonaws.com`
      ).replace(/\/$/, '');

      return {
        url: `${endpointBase}/${s3Key}`,
        key: s3Key,
        sizeBytes: buffer.length,
        mimeType,
        storageBackend: 's3-cloud',
      };
    }

    // Local S3-keyed fallback for local/preview execution
    const targetFolder = path.join(this.uploadsDir, cleanFolder);
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    const filePath = path.join(targetFolder, filename);
    await fs.promises.writeFile(filePath, buffer);

    const relativeUrl = `/uploads/${cleanFolder}/${filename}`.replace(/\\/g, '/');

    return {
      url: relativeUrl,
      key: s3Key,
      sizeBytes: buffer.length,
      mimeType,
      storageBackend: 's3-compatible-local',
    };
  }

  private getExtensionFromMime(mime: string): string {
    switch (mime) {
      case 'image/jpeg':
      case 'image/jpg':
        return '.jpg';
      case 'image/png':
        return '.png';
      case 'image/webp':
        return '.webp';
      case 'video/mp4':
        return '.mp4';
      case 'video/webm':
        return '.webm';
      case 'video/quicktime':
        return '.mov';
      default:
        return '.bin';
    }
  }
}

export const storageService = new StorageService();
