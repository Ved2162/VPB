import { isIP } from 'node:net';

// Set only when the trusted ingress removes and replaces this header on EVERY
// request and the Node port cannot be reached directly. Never infer trust from XFF.
export function clientAddress(req: Pick<Request, 'headers'>): string | null {
  const configured = process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase();
  if (configured && /^[a-z][a-z0-9-]*$/.test(configured)) {
    const value = req.headers.get(configured)?.trim();
    return value && isIP(value) ? value : null;
  }
  const value = process.env.VERCEL === '1'
    ? req.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
    : undefined;
  return value && isIP(value) ? value : null;
}
