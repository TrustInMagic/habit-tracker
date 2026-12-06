import 'server-only';

import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

// Keep one client per serverless function instance. In development, also keep
// it on globalThis so Next.js hot reload does not create extra clients.
let prismaInstance = globalForPrisma.prisma;

export function getPrisma() {
  if (prismaInstance) return prismaInstance;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is missing. Add your Neon pooled connection string to the environment.',
    );
  }

  // Prisma's Neon adapter uses WebSockets. The ws package supplies the
  // WebSocket implementation in the Node.js runtime used by Vercel.
  neonConfig.webSocketConstructor = ws;

  const adapter = new PrismaNeon({ connectionString });
  prismaInstance = new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

  if (process.env.NODE_ENV !== 'production') {
    globalForPrisma.prisma = prismaInstance;
  }

  return prismaInstance;
}
