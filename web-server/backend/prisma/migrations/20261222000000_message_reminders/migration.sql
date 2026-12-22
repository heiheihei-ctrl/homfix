CREATE TYPE "ReminderRecordStatus" AS ENUM ('PENDING', 'ACKNOWLEDGED', 'FAILED', 'CANCELLED');

CREATE TABLE "message_reminder_rules" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "reminder_type" VARCHAR(40) NOT NULL,
    "audience" VARCHAR(20) NOT NULL DEFAULT 'both',
    "trigger_node" VARCHAR(64) NOT NULL,
    "order_types" JSONB NOT NULL DEFAULT '[]',
    "advance_minutes" JSONB NOT NULL DEFAULT '[]',
    "display_modes" JSONB NOT NULL DEFAULT '[]',
    "popup_style" VARCHAR(32) NOT NULL DEFAULT 'classic',
    "require_confirm" BOOLEAN NOT NULL DEFAULT false,
    "mask_closable" BOOLEAN NOT NULL DEFAULT true,
    "buttons" JSONB NOT NULL DEFAULT '[]',
    "templates" JSONB NOT NULL DEFAULT '{}',
    "quiet_hours" JSONB NOT NULL DEFAULT '{}',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "re_trigger_on_change" BOOLEAN NOT NULL DEFAULT true,
    "void_on_cancel" BOOLEAN NOT NULL DEFAULT true,
    "deduplicate" BOOLEAN NOT NULL DEFAULT true,
    "retry_on_failure" BOOLEAN NOT NULL DEFAULT true,
    "retry_count" INTEGER NOT NULL DEFAULT 3,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_reminder_rules_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "message_reminder_records" (
    "id" TEXT NOT NULL,
    "rule_id" INTEGER NOT NULL,
    "account_id" VARCHAR(64) NOT NULL,
    "audience" VARCHAR(20) NOT NULL,
    "order_no" VARCHAR(32) NOT NULL,
    "order_id" INTEGER,
    "trigger_node" VARCHAR(64) NOT NULL,
    "advance_minutes" INTEGER NOT NULL,
    "scheduled_for" TIMESTAMP(3) NOT NULL,
    "due_at" TIMESTAMP(3) NOT NULL,
    "context_key" VARCHAR(160) NOT NULL,
    "status" "ReminderRecordStatus" NOT NULL DEFAULT 'PENDING',
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" VARCHAR(1000),
    "acknowledged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "message_reminder_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "message_reminder_rules_code_key" ON "message_reminder_rules"("code");
CREATE INDEX "message_reminder_rules_enabled_trigger_node_idx" ON "message_reminder_rules"("enabled", "trigger_node");
CREATE UNIQUE INDEX "message_reminder_records_rule_id_account_id_order_no_trigger_n_key"
    ON "message_reminder_records"("rule_id", "account_id", "order_no", "trigger_node", "scheduled_for", "advance_minutes", "context_key");
CREATE INDEX "message_reminder_records_account_id_status_scheduled_for_idx"
    ON "message_reminder_records"("account_id", "status", "scheduled_for");
CREATE INDEX "message_reminder_records_order_no_status_idx" ON "message_reminder_records"("order_no", "status");
CREATE INDEX "message_reminder_records_created_at_idx" ON "message_reminder_records"("created_at");
ALTER TABLE "message_reminder_records"
    ADD CONSTRAINT "message_reminder_records_rule_id_fkey"
    FOREIGN KEY ("rule_id") REFERENCES "message_reminder_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION;