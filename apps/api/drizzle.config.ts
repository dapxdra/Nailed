import { defineConfig } from 'drizzle-kit';

// Only to generate the migrations. `src/db/migrate.ts` applies them.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
});
