import { compare, hash } from 'bcryptjs';

const COST = 10;

/** bcrypt embeds its salt in the hash, so there is no separate salt column. */
export function hashPassword(plain: string): Promise<string> {
  return hash(plain, COST);
}

export function verifyPassword(plain: string, hashed: string | null | undefined): Promise<boolean> {
  return hashed ? compare(plain, hashed) : Promise.resolve(false);
}
