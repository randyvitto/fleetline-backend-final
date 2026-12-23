import { Transform } from 'class-transformer';

/** 'YYYY-MM-DD' (calendar date, no time). */
export const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** "3171 0000-0000 0001" -> "3171000000000001", "a1234567" -> "A1234567". */
export function DocumentNumber(): PropertyDecorator {
  return Transform(({ value }) => (typeof value === 'string' ? value.replace(/[\s\-.]/g, '').toUpperCase() : value));
}

/** ISO 3166-1 alpha-2, uppercased; defaults to "ID" when omitted. */
export function CountryCode(): PropertyDecorator {
  return Transform(({ value }) =>
    value === undefined || value === null || value === '' ? 'ID' : String(value).trim().toUpperCase(),
  );
}
