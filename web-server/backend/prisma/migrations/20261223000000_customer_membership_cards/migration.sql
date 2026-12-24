ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'AWAITING_PAYMENT';

CREATE TABLE "customer_membership_cards" (
    "id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "template_id" INTEGER,
    "purchase_order_no" VARCHAR(32) NOT NULL,
    "names" JSONB NOT NULL,
    "kind" TEXT NOT NULL,
    "validity_days" INTEGER NOT NULL,
    "total_uses" INTEGER NOT NULL,
    "remaining_uses" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "services" JSONB NOT NULL,
    "rules" TEXT NOT NULL DEFAULT '',
    "terms" TEXT NOT NULL DEFAULT '',
    "activated_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "customer_membership_cards_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "membership_card_redemptions" (
    "id" TEXT NOT NULL,
    "card_id" TEXT NOT NULL,
    "customer_id" TEXT NOT NULL,
    "order_no" VARCHAR(32) NOT NULL,
    "service_id" INTEGER NOT NULL,
    "uses" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REDEEMED',
    "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "membership_card_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_membership_cards_purchase_order_no_key" ON "customer_membership_cards"("purchase_order_no");
CREATE INDEX "customer_membership_cards_customer_id_status_idx" ON "customer_membership_cards"("customer_id", "status");
CREATE INDEX "customer_membership_cards_template_id_idx" ON "customer_membership_cards"("template_id");
CREATE UNIQUE INDEX "membership_card_redemptions_order_no_key" ON "membership_card_redemptions"("order_no");
CREATE INDEX "membership_card_redemptions_card_id_idx" ON "membership_card_redemptions"("card_id");
CREATE INDEX "membership_card_redemptions_customer_id_idx" ON "membership_card_redemptions"("customer_id");

ALTER TABLE "customer_membership_cards" ADD CONSTRAINT "customer_membership_cards_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "mobile_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customer_membership_cards" ADD CONSTRAINT "customer_membership_cards_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "membership_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "membership_card_redemptions" ADD CONSTRAINT "membership_card_redemptions_card_id_fkey" FOREIGN KEY ("card_id") REFERENCES "customer_membership_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
