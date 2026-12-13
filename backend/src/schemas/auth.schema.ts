import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email'));

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(50),
    email, // trimmed + lowercased, then checked
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters') // bcrypt ignores anything past 72 bytes
      .regex(/[A-Za-z]/, 'Password must contain a letter')
      .regex(/[0-9]/, 'Password must contain a number'),
    confirmPassword: z.string(),
  })
  // runs after the fields above are valid: compare the two passwords
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'], // attach the error to this field
  });

// Looser than register on purpose: no strength rules, so old passwords still work if the rules change
export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});
