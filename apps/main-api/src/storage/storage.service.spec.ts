import { BadRequestException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MainConfig } from '../config/app.config';
import { StorageService } from './storage.service';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const file = (buffer: Buffer, mimetype = 'image/png') =>
  ({ buffer, size: buffer.length, mimetype, originalname: 'x.png' }) as Express.Multer.File;

describe('StorageService', () => {
  let dir: string;
  const service = (storage: Partial<MainConfig['storage']>) =>
    new StorageService({
      storage: {
        provider: 'local',
        imgurClientId: '',
        uploadsDir: dir,
        publicBaseUrl: 'http://localhost:4000',
        ...storage,
      },
    } as MainConfig);

  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'fleetline-uploads-'))));
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  it('stores locally and returns a public /uploads URL', async () => {
    const stored = await service({}).upload(file(PNG), 'identity-documents');
    expect(stored.provider).toBe('local');
    expect(stored.url).toMatch(/^http:\/\/localhost:4000\/uploads\/identity-documents\/[0-9a-f-]{36}\.png$/);
    const path = join(dir, 'identity-documents', stored.url.split('/').pop()!);
    expect(readFileSync(path).equals(PNG)).toBe(true);
  });

  it('uses the detected type, not the client mimetype, for the extension', async () => {
    const stored = await service({}).upload(file(PNG, 'image/jpeg'), 'cars');
    expect(stored.url.endsWith('.png')).toBe(true);
  });

  it('rejects a missing file, non-images and files over 5 MB', async () => {
    const s = service({});
    await expect(s.upload(undefined, 'cars')).rejects.toBeInstanceOf(BadRequestException);
    await expect(s.upload(file(Buffer.from('<html>'), 'image/png'), 'cars')).rejects.toBeInstanceOf(
      UnsupportedMediaTypeException,
    );
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    await expect(s.upload(file(big), 'cars')).rejects.toBeInstanceOf(PayloadTooLargeException);
  });

  it('uploads to Imgur with the Client-ID header and stores the returned link', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: { link: 'https://i.imgur.com/abc123.png' }, success: true }), {
        status: 200,
      }),
    );
    const stored = await service({ provider: 'imgur', imgurClientId: 'cid' }).upload(file(PNG), 'cars');
    expect(stored).toEqual({ url: 'https://i.imgur.com/abc123.png', provider: 'imgur' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.imgur.com/3/image');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Client-ID cid');
    expect(existsSync(join(dir, 'cars'))).toBe(false);
  });

  it('falls back to local disk when Imgur fails or is not configured', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('getaddrinfo ENOTFOUND api.imgur.com'));
    const failed = await service({ provider: 'imgur', imgurClientId: 'cid' }).upload(file(PNG), 'cars');
    expect(failed.provider).toBe('local');

    const noKey = await service({ provider: 'imgur', imgurClientId: '' }).upload(file(PNG), 'cars');
    expect(noKey.provider).toBe('local');
  });

  it('refuses unsafe folder names', async () => {
    await expect(service({}).upload(file(PNG), '../etc')).rejects.toThrow('Invalid storage folder');
  });
});
