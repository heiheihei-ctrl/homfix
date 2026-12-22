CREATE TABLE "membership_cards" (
    "id" SERIAL PRIMARY KEY,
    "names" JSONB NOT NULL,
    "kind" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "validity_days" INTEGER NOT NULL,
    "total_uses" INTEGER NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "list_price_cents" INTEGER,
    "stock" INTEGER,
    "purchase_limit" INTEGER,
    "services" JSONB NOT NULL,
    "rules" TEXT NOT NULL DEFAULT '',
    "terms" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
