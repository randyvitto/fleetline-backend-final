import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { AllowedImageType, detectImageType, EXTENSION, MAX_UPLOAD_BYTES } from './image-type';

export interface StoredFile {
  url: string;
  provider: 'imgur' | 'local';
}

const IMGUR_URL = 'https://api.imgur.com/3/image';
const IMGUR_TIMEOUT_MS = 15_000;
const FOLDER_PATTERN = /^[a-z0-9-]+$/;

/**
 * Stores images and returns a URL (only URLs go in the database).
 * Imgur first (anonymous upload); local disk when STORAGE_PROVIDER=local, no
 * IMGUR_CLIENT_ID, or Imgur fails, so the demo survives a dropped connection.
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(@Inject(MAIN_CONFIG) private readonly config: MainConfig) {}

  async upload(file: Express.Multer.File | undefined, folder: string): Promise<StoredFile> {
    if (!FOLDER_PATTERN.test(folder)) throw new Error(`Invalid storage folder "${folder}"`);
    const { buffer, type } = this.validate(file);
    const { provider, imgurClientId } = this.config.storage;

    if (provider === 'imgur' && imgurClientId) {
      try {
        return { url: await this.uploadToImgur(buffer, type, imgurClientId), provider: 'imgur' };
      } catch (err) {
        this.logger.warn(`Imgur upload failed, falling back to local disk: ${err.message}`);
      }
    } else if (provider === 'imgur') {
      this.logger.warn('IMGUR_CLIENT_ID is empty, storing upload on local disk');
    }
    return { url: await this.saveLocally(buffer, type, folder), provider: 'local' };
  }

  /** Size and real content type (magic bytes, not the client-sent mimetype). */
  private validate(file: Express.Multer.File | undefined): { buffer: Buffer; type: AllowedImageType } {
    if (!file?.buffer?.length) throw new BadRequestException('photo is required');
    if (file.buffer.length > MAX_UPLOAD_BYTES) throw new PayloadTooLargeException('photo must be 5 MB or smaller');
    const type = detectImageType(file.buffer);
    if (!type) throw new UnsupportedMediaTypeException('photo must be a JPEG, PNG or WebP image');
    return { buffer: file.buffer, type };
  }

  private async uploadToImgur(buffer: Buffer, type: AllowedImageType, clientId: string): Promise<string> {
    const form = new FormData();
    form.append('image', new Blob([new Uint8Array(buffer)], { type }), `upload.${EXTENSION[type]}`);
    form.append('type', 'file');
    const res = await fetch(IMGUR_URL, {
      method: 'POST',
      headers: { Authorization: `Client-ID ${clientId}` },
      body: form,
      signal: AbortSignal.timeout(IMGUR_TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as { data?: { link?: string; error?: unknown } } | null;
    if (!res.ok || !json?.data?.link) {
      throw new Error(`HTTP ${res.status} ${JSON.stringify(json?.data?.error ?? '')}`.trim());
    }
    return json.data.link;
  }

  private async saveLocally(buffer: Buffer, type: AllowedImageType, folder: string): Promise<string> {
    const dir = join(this.config.storage.uploadsDir, folder);
    await mkdir(dir, { recursive: true });
    const name = `${randomUUID()}.${EXTENSION[type]}`;
    await writeFile(join(dir, name), buffer);
    return `${this.config.storage.publicBaseUrl}/uploads/${folder}/${name}`;
  }
}
