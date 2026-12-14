-- Modify "webhook_event" table
ALTER TABLE "webhook_event" ADD COLUMN "state" character varying NOT NULL DEFAULT 'pending';
