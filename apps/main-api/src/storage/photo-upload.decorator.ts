import { applyDecorators, Type, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiPayloadTooLargeResponse, ApiUnsupportedMediaTypeResponse } from '@nestjs/swagger';
import { MAX_UPLOAD_BYTES } from './image-type';

/**
 * multipart/form-data endpoint with one image field named `photo` (kept in
 * memory, max 5 MB) plus the text fields of `bodyType`.
 */
export function PhotoUpload(bodyType: Type<unknown>) {
  return applyDecorators(
    UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } })),
    ApiConsumes('multipart/form-data'),
    ApiBody({ type: bodyType }),
    ApiPayloadTooLargeResponse({ description: 'photo larger than 5 MB' }),
    ApiUnsupportedMediaTypeResponse({ description: 'photo is not JPEG, PNG or WebP' }),
  );
}
