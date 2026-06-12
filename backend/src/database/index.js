const { Pool } = require('pg');
const config = require('../config');
const logger = require('../config/logger');

const pool = new Pool(config.db);

pool.on('error', (err) => {
  logger.error('Unexpected PostgreSQL client error:', err);
});

async function query(text, params) {
  const start = Date.now();
  const res = await pool.query(text, params);
  const duration = Date.now() - start;
  logger.debug(`DB query [${duration}ms]: ${text.substring(0, 80)}`);
  return res;
}

async function getClient() {
  return pool.connect();
}

async function healthCheck() {
  const res = await query('SELECT 1 AS ok');
  return res.rows[0].ok === 1;
}

module.exports = { query, getClient, pool, healthCheck };
