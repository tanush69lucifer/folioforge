const env = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { seed } = require('../scripts/seed');
const { User, Portfolio } = require('./models');

async function main() {
  const { inMemory } = await connectDB();
  // Ensure templates + admin always exist; full demo data when the DB is empty (always true in-memory).
  const empty = (await User.countDocuments()) === 0;
  if (inMemory || empty) await seed({ silent: false });
  // Clear stale locks/states from a previous crash
  await Portfolio.updateMany({ syncLock: true }, { syncLock: false });
  await Portfolio.updateMany({ status: 'GENERATING' }, { status: 'FAILED', failureReason: 'Server restarted during generation — please retry' });

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`\n  FolioForge API  ->  http://localhost:${env.PORT}/api/v1`);
    console.log(`  Swagger docs    ->  http://localhost:${env.PORT}/api/docs`);
    console.log(`  GitHub token    ->  ${env.GITHUB_APP_TOKEN ? 'APP token set (5000 req/h)' : 'none (60 req/h) — set GITHUB_APP_TOKEN'}`);
    console.log(`  AI chain        ->  ${[env.GEMINI_API_KEY && 'gemini', env.GROQ_API_KEY && 'groq', 'local'].filter(Boolean).join(' -> ')}\n`);
  });
}

main().catch((e) => {
  console.error('Failed to start server:', e);
  process.exit(1);
});
