-- Executed by the postgres image on first start (empty volume only),
-- connected to POSTGRES_DB (fleetline) as POSTGRES_USER.
-- If you change PAYMENT_DB_NAME, change the name here too.

-- Needed by the anti double-booking exclusion constraints. The main-api
-- migration also runs CREATE EXTENSION IF NOT EXISTS (btree_gist is a
-- trusted extension, so the database owner may create it).
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE DATABASE fleetline_payment;
