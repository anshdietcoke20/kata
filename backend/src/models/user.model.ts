import mongoose, { type HydratedDocument, type InferSchemaType } from 'mongoose';

export const ROLES = ['user', 'admin'] as const;

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true, // "  Ansh  " -> "Ansh"
    },
    email: {
      type: String,
      required: true,
      unique: true, // unique index in MongoDB: no two users with the same email
      lowercase: true, // "Ansh@X.com" and "ansh@x.com" are the same user
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false, // never returned by queries unless asked for with .select('+password')
    },
    // set to 'admin' only via scripts/make-admin.ts, never from a request body
    role: {
      type: String,
      enum: ROLES,
      default: 'user',
    },
    // SHA-256 hash of the user's current refresh token; null = logged out
    refreshTokenHash: {
      type: String,
      default: null,
      select: false,
    },
  },
  { timestamps: true }, // adds createdAt and updatedAt automatically
);

export type UserAttrs = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserAttrs>;
export const User = mongoose.model('User', userSchema);
