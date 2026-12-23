import { Transform } from 'class-transformer';

/**
 * Query strings and multipart fields arrive as strings: "false" must become
 * false (a plain Boolean("false") would be true). Unknown values stay as-is
 * so @IsBoolean can reject them.
 */
export function ToBoolean(): PropertyDecorator {
  return Transform(({ value }) => {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  });
}

/** Trims strings; empty strings become undefined so @IsOptional applies. */
export function Trim(): PropertyDecorator {
  return Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  });
}

/** Lowercases and trims (emails, usernames). */
export function Normalize(): PropertyDecorator {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
}
