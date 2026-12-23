/** The signed-in customer, as returned by /me and the auth endpoints. Never contains the password. */
export class UserProfileDto {
  id: number;
  name: string;
  email: string;
  /** null until the user adds one (Google sign-ups start without a phone). */
  phoneNumber: string | null;
  /** false for Google-only accounts. */
  hasPassword: boolean;
  googleLinked: boolean;
  createdAt: Date;
}
