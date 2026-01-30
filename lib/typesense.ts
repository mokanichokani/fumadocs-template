import Typesense from 'typesense';

const host = process.env.TYPESENSE_HOST;
const port = process.env.TYPESENSE_PORT ? Number(process.env.TYPESENSE_PORT) : undefined;
const protocol = process.env.TYPESENSE_PROTOCOL;
const apiKey = process.env.TYPESENSE_ADMIN_API_KEY ?? process.env.TYPESENSE_API_KEY;

if (!host || !port || !protocol || !apiKey) {
  throw new Error(
    'Missing Typesense env vars. Set TYPESENSE_HOST, TYPESENSE_PORT, TYPESENSE_PROTOCOL, TYPESENSE_ADMIN_API_KEY or TYPESENSE_API_KEY.',
  );
}

export const TYPESENSE_COLLECTION = process.env.TYPESENSE_COLLECTION ?? 'docs';

export const typesense = new Typesense.Client({
  nodes: [
    {
      host,
      port,
      protocol,
    },
  ],
  apiKey,
  connectionTimeoutSeconds: 2,
});
