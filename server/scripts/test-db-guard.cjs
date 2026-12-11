// Database-writing tests and reset seeds are restricted to an explicitly named local database.
function assertTestDatabase(url, label) {
  let parsed;
  try { parsed = new URL(url || ''); } catch { throw new Error(`${label} must be a local trustdesk_test PostgreSQL URL`); }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname) || parsed.pathname !== '/trustdesk_test') {
    throw new Error(`${label} must be a local trustdesk_test PostgreSQL URL`);
  }
}
module.exports = { assertTestDatabase };
