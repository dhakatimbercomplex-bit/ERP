const { Client } = require('pg');
require('dotenv').config();
const client = new Client({ connectionString: process.env.DATABASE_URL });
client.connect()
  .then(() => client.query(`
    CREATE TABLE IF NOT EXISTS "DeliveryNoteOrder" (
      id SERIAL PRIMARY KEY,
      "deliveryNoteId" INT NOT NULL REFERENCES "DeliveryNote"(id) ON DELETE CASCADE,
      "orderId" INT NOT NULL REFERENCES "SalesOrder"(id)
    );
  `))
  .then(() => { console.log('Migration OK'); client.end(); })
  .catch(e => { console.error('Error:', e.message); client.end(); process.exit(1); });
