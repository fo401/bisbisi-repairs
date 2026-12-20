import { z } from 'zod';

// Checked once at start: a half-configured payment integration should fail now, not when a customer taps Pay.
const schema = z.object({
  MPESA_MODE: z.enum(['mock', 'sandbox']).default('mock'),
  MPESA_CONSUMER_KEY: z.string().default(''),
  MPESA_CONSUMER_SECRET: z.string().default(''),
  MPESA_SHORTCODE: z.string().default('174379'), // Safaricom's public test shortcode
  MPESA_PASSKEY: z.string().default(''),
  MPESA_CALLBACK_URL: z.string().default(''),
  MPESA_CALLBACK_TOKEN: z.string().default(''),
  SMS_MODE: z.enum(['mock', 'sandbox']).default('mock'),
  AT_USERNAME: z.string().default('sandbox'),
  AT_API_KEY: z.string().default(''),
  AT_SENDER_ID: z.string().default(''),
});

const env = schema.parse(process.env);
const needs = [
  ...(env.MPESA_MODE === 'sandbox' ? ['MPESA_CONSUMER_KEY', 'MPESA_CONSUMER_SECRET', 'MPESA_PASSKEY', 'MPESA_CALLBACK_URL', 'MPESA_CALLBACK_TOKEN'] : []),
  ...(env.SMS_MODE === 'sandbox' ? ['AT_API_KEY'] : []),
].filter((name) => !env[name]);
if (needs.length) throw new Error(`Missing settings: ${needs.join(', ')}`);

export const config = { ...env, simulated: env.MPESA_MODE === 'mock' };
