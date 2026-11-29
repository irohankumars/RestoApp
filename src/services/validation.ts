import { z } from 'zod';

export const name = z.string().trim().min(2, 'Enter at least two characters.').max(100, 'Use up to 100 characters.');
export const description = z.string().trim().max(500, 'Use up to 500 characters.');
export const coordinate = z.number().min(0).max(1);
export const imageReference = z.string().regex(/^[0-9a-f-]{36}\.jpg$/).nullable();

export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? 'Check the values and try again.');
  return result.data;
}

