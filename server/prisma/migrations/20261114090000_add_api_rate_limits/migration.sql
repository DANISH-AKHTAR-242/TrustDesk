CREATE TABLE "api_rate_limit" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "subject_hash" TEXT NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "api_rate_limit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "api_rate_limit_scope_subject_hash_window_start_key"
ON "api_rate_limit"("scope", "subject_hash", "window_start");

CREATE INDEX "api_rate_limit_window_start_idx" ON "api_rate_limit"("window_start");
