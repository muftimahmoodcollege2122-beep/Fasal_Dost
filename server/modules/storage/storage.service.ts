// ─────────────────────────────────────────────────────────────────────────────
// server/modules/storage/storage.service.ts
// S3-Compatible Object Storage Service (@aws-sdk/client-s3)
// Durable S3 storage is mandatory in production; local /public/uploads is dev/test only.
// ─────────────────────────────────────────────────────────────────────────────

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { AppError } from '../../core/types';

export interface UploadResult {
  url: string;
  key: string;
  sizeBytes: number;
  mimeType: string;
  storageBackend: 's3-compatible-local' | 's3-cloud';
}

const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25MB

export function isProductionStorageRuntime(
  env: Record<string, string | undefined> = process.env
): boolean {
  return (env.NODE_ENV || 'development').trim().toLowerCase() === 'production';
}

export class StorageService {
  private uploadsDir: string;
  private s3Client: S3Client | null = null;
  private s3Bucket: string;
  private s3PublicBaseUrl: string;
  private readonly env: Record<string, string | undefined>;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.env = env;
    this.uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');

    this.s3Bucket = env.S3_BUCKET?.trim() || '';
    this.s3PublicBaseUrl = env.S3_PUBLIC_BASE_URL?.trim() || '';

    const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
    const endpoint = env.S3_ENDPOINT?.trim();
    const region = env.S3_REGION?.trim() || 'us-east-1';

    if (this.s3Bucket && accessKeyId && secretAccessKey) {
      this.s3Client = new S3Client({
        region,
        ...(endpoint ? { endpoint, forcePathStyle: true } : {}),
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
    } else if (!isProductionStorageRuntime(env) && !fs.existsSync(this.uploadsDir)) {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  public isS3Configured(): boolean {
    return Boolean(this.s3Client && this.s3Bucket);
  }

  public getStorageStatus(env: Record<string, string | undefined> = this.env): {
    mode: 's3-cloud' | 'local-dev-only' | 'misconfigured-production';
    durable: boolean;
    ready: boolean;
  } {
    if (this.isS3Configured()) {
      return { mode: 's3-cloud', durable: true, ready: true };
    }
    if (isProductionStorageRuntime(env)) {
      return { mode: 'misconfigured-production', durable: false, ready: false };
    }
    return { mode: 'local-dev-only', durable: false, ready: true };
  }

  public assertDurableStorageForProduction(
    env: Record<string, string | undefined> = this.env
  ): void {
    if (isProductionStorageRuntime(env) && !this.isS3Configured()) {
      throw new AppError(
        'Durable S3-compatible object storage (S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY) is required in production. Local /public/uploads fallback is disabled.',
        503,
        'DURABLE_STORAGE_REQUIRED'
      );
    }
  }

  /**
   * Upload base64 media into durable S3-compatible object storage (or local dev storage in non-production)
   */
  public async uploadMedia(
    folder: string,
    fileData: string,
    originalName?: string
  ): Promise<UploadResult> {
    if (!fileData || typeof fileData !== 'string') {
      throw new AppError('Media payload is required', 400, 'VALIDATION_ERROR');
    }

    let mimeType = 'image/jpeg';
    let base64Clean = fileData.trim();

    if (base64Clean.startsWith('data:')) {
      const match = base64Clean.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        throw new AppError('Invalid base64 data URI', 400, 'INVALID_MEDIA_PAYLOAD');
      }
      mimeType = match[1].toLowerCase().trim();
      base64Clean = match[2];
    }

    if (!ALLOWED_MEDIA_MIME_TYPES.has(mimeType)) {
      throw new AppError(`Unsupported media MIME type: ${mimeType}`, 400, 'UNSUPPORTED_MEDIA_TYPE');
    }

    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0) {
      throw new AppError('Uploaded media payload is empty', 400, 'EMPTY_MEDIA_PAYLOAD');
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError('Uploaded media exceeds 25MB limit', 413, 'MEDIA_TOO_LARGE');
    }

    const extension =
      this.getExtensionFromMime(mimeType) || (originalName ? path.extname(originalName) : '.jpg');
    const randomHex = crypto.randomBytes(8).toString('hex');
    const filename = `${Date.now()}_${randomHex}${extension}`;
    const cleanFolder =
      folder
        .replace(/[^a-zA-Z0-9_\-\/]/g, '')
        .replace(/\.\./g, '')
        .replace(/^\/+|\/+$/g, '') || 'general';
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

    // Production MUST NOT silently write permanent farmer photographs to ephemeral local disk
    this.assertDurableStorageForProduction();

    // Local S3-keyed fallback strictly for development / controlled testing
    const targetFolder = path.resolve(this.uploadsDir, cleanFolder);
    if (!targetFolder.startsWith(this.uploadsDir + path.sep) && targetFolder !== this.uploadsDir) {
      throw new AppError('Invalid upload folder path', 400, 'INVALID_PATH');
    }
    if (!fs.existsSync(targetFolder)) {
      fs.mkdirSync(targetFolder, { recursive: true });
    }

    const filePath = path.resolve(targetFolder, filename);
    if (!filePath.startsWith(this.uploadsDir + path.sep)) {
      throw new AppError('Invalid upload target path', 400, 'INVALID_PATH');
    }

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
        return '.jpg';
    }
  }
}

export const storageService = new StorageService();
