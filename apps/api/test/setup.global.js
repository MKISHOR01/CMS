const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/** Fresh SQLite database with the current schema and one super admin. */
module.exports = async () => {
  const db = path.join(__dirname, 'test.db');
  for (const f of [db, db + '-journal']) if (fs.existsSync(f)) fs.rmSync(f);
  const env = { ...process.env, DATABASE_URL: 'file:' + db };
  execSync('npx prisma db push --skip-generate --accept-data-loss', { cwd: path.join(__dirname, '..'), env, stdio: 'pipe' });
  const { PrismaClient } = require('@prisma/client');
  const bcrypt = require('bcryptjs');
  const prisma = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
  await prisma.user.create({ data: { email: 'super@test.local', name: 'Super', role: 'super_admin', passwordHash: await bcrypt.hash('SuperPass123', 4) } });
  await prisma.$disconnect();
};
