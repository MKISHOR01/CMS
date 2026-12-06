// Runs before every test file: point the app at the throwaway database and safe test secrets.
const path = require('path');
const os = require('os');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:' + path.join(__dirname, 'test.db');
process.env.JWT_ACCESS_SECRET = 'test-access-secret-test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-test-refresh-secret';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'cms-test-uploads');
process.env.PUBLIC_BASE_URL = 'http://localhost:4000';
process.env.ADMIN_URL = 'http://localhost:3000/cms-admin';
