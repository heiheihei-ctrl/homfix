CREATE TABLE "mobile_payment_checkouts" (
  "invoice" VARCHAR(32) NOT NULL PRIMARY KEY,
  "order_no" VARCHAR(32) NOT NULL REFERENCES "orders"("order_no"),
  "amount" DECIMAL(12, 2) NOT NULL,
  "entries" JSONB NOT NULL,
  "pay_unique" VARCHAR(255),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "mobile_payment_checkouts_order_no_idx" ON "mobile_payment_checkouts"("order_no");
CREATE UNIQUE INDEX "mobile_payment_checkouts_pay_unique_key" ON "mobile_payment_checkouts"("pay_unique");
