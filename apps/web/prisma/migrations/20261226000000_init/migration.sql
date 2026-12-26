-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "sectors" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(3) NOT NULL,
    "name" VARCHAR(64) NOT NULL,
    "flank_orientation" VARCHAR(64) NOT NULL,
    "active_span" VARCHAR(32) NOT NULL,
    "raw_records" INTEGER NOT NULL,
    "train_samples" INTEGER NOT NULL,
    "val_samples" INTEGER NOT NULL,
    "test_samples" INTEGER NOT NULL,
    "candidate_features" INTEGER NOT NULL,
    "kept_features" INTEGER NOT NULL,
    "pruned_features" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reflectors" (
    "id" TEXT NOT NULL,
    "sector_id" TEXT NOT NULL,
    "code" VARCHAR(6) NOT NULL,
    "label" VARCHAR(100) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reflectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ingestion_batches" (
    "id" TEXT NOT NULL,
    "batch_name" VARCHAR(255) NOT NULL,
    "file_hash_sha256" VARCHAR(64) NOT NULL,
    "total_rows" INTEGER NOT NULL,
    "processed_rows" INTEGER NOT NULL DEFAULT 0,
    "rejected_mri_count" INTEGER NOT NULL DEFAULT 0,
    "invalid_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "clipped_count" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ingestion_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edm_observations" (
    "id" TEXT NOT NULL,
    "reflector_id" TEXT NOT NULL,
    "batch_id" TEXT NOT NULL,
    "observed_date" DATE NOT NULL,
    "distance_m" DOUBLE PRECISION NOT NULL,
    "rate_mm_day" DOUBLE PRECISION,
    "was_clipped" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "edm_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_bundles" (
    "id" TEXT NOT NULL,
    "sector_id" TEXT NOT NULL,
    "regime" VARCHAR(24) NOT NULL,
    "algorithm" VARCHAR(16) NOT NULL,
    "artifact_path" VARCHAR(255) NOT NULL,
    "artifact_checksum" VARCHAR(64) NOT NULL,
    "hyperparameters" JSONB NOT NULL,
    "candidate_features" INTEGER NOT NULL,
    "kept_features" INTEGER NOT NULL,
    "pruned_features" INTEGER NOT NULL,
    "support_c0" INTEGER NOT NULL,
    "macro_f1" DOUBLE PRECISION,
    "recall_c0" DOUBLE PRECISION,
    "precision_c0" DOUBLE PRECISION,
    "brier_score" DOUBLE PRECISION,
    "false_alarms_per_year" DOUBLE PRECISION,
    "default_threshold" DOUBLE PRECISION NOT NULL DEFAULT 0.30,
    "is_evaluable" BOOLEAN NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "trained_until" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "model_bundles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deformation_predictions" (
    "id" TEXT NOT NULL,
    "sector_id" TEXT NOT NULL,
    "model_bundle_id" TEXT,
    "origin_date" DATE NOT NULL,
    "target_date" DATE NOT NULL,
    "current_slope" DOUBLE PRECISION NOT NULL,
    "predicted_class" VARCHAR(16),
    "p_inflation" DOUBLE PRECISION,
    "p_normal" DOUBLE PRECISION,
    "p_deflation" DOUBLE PRECISION,
    "threshold_used" DECIMAL(4,2) NOT NULL,
    "is_simulation" BOOLEAN NOT NULL DEFAULT false,
    "rule_triggered" BOOLEAN NOT NULL,
    "ml_triggered" BOOLEAN NOT NULL,
    "active_reflector_count" INTEGER NOT NULL,
    "clipped_slope_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deformation_predictions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_events" (
    "id" TEXT NOT NULL,
    "sector_id" TEXT NOT NULL,
    "prediction_id" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'GENERATED',
    "severity" VARCHAR(16) NOT NULL,
    "trigger_source" VARCHAR(8) NOT NULL,
    "current_slope" DOUBLE PRECISION NOT NULL,
    "p_inflation" DOUBLE PRECISION,
    "threshold_used" DECIMAL(4,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alert_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hitl_review_logs" (
    "id" TEXT NOT NULL,
    "alert_event_id" TEXT NOT NULL,
    "from_status" VARCHAR(20) NOT NULL,
    "to_status" VARCHAR(20) NOT NULL,
    "reviewer_name" VARCHAR(120) NOT NULL,
    "reviewer_role" VARCHAR(80) NOT NULL,
    "rationale" TEXT NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hitl_review_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "action" VARCHAR(40) NOT NULL,
    "entity_type" VARCHAR(64) NOT NULL,
    "entity_id" VARCHAR(128) NOT NULL,
    "actor_name" VARCHAR(120) NOT NULL,
    "actor_role" VARCHAR(80) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sectors_code_key" ON "sectors"("code");

-- CreateIndex
CREATE UNIQUE INDEX "reflectors_code_key" ON "reflectors"("code");

-- CreateIndex
CREATE INDEX "reflectors_sector_id_is_active_idx" ON "reflectors"("sector_id", "is_active");

-- CreateIndex
CREATE INDEX "ingestion_batches_file_hash_sha256_idx" ON "ingestion_batches"("file_hash_sha256");

-- CreateIndex
CREATE INDEX "ingestion_batches_uploaded_at_idx" ON "ingestion_batches"("uploaded_at");

-- CreateIndex
CREATE INDEX "edm_observations_observed_date_idx" ON "edm_observations"("observed_date");

-- CreateIndex
CREATE INDEX "edm_observations_batch_id_idx" ON "edm_observations"("batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "edm_observations_reflector_id_observed_date_key" ON "edm_observations"("reflector_id", "observed_date");

-- CreateIndex
CREATE UNIQUE INDEX "model_bundles_sector_id_regime_key" ON "model_bundles"("sector_id", "regime");

-- CreateIndex
CREATE INDEX "deformation_predictions_sector_id_target_date_idx" ON "deformation_predictions"("sector_id", "target_date");

-- CreateIndex
CREATE UNIQUE INDEX "deformation_predictions_sector_id_target_date_threshold_use_key" ON "deformation_predictions"("sector_id", "target_date", "threshold_used", "is_simulation");

-- CreateIndex
CREATE UNIQUE INDEX "alert_events_prediction_id_key" ON "alert_events"("prediction_id");

-- CreateIndex
CREATE INDEX "alert_events_status_severity_created_at_idx" ON "alert_events"("status", "severity", "created_at");

-- CreateIndex
CREATE INDEX "alert_events_sector_id_status_idx" ON "alert_events"("sector_id", "status");

-- CreateIndex
CREATE INDEX "hitl_review_logs_alert_event_id_reviewed_at_idx" ON "hitl_review_logs"("alert_event_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "reflectors" ADD CONSTRAINT "reflectors_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edm_observations" ADD CONSTRAINT "edm_observations_reflector_id_fkey" FOREIGN KEY ("reflector_id") REFERENCES "reflectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "edm_observations" ADD CONSTRAINT "edm_observations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "ingestion_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_bundles" ADD CONSTRAINT "model_bundles_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deformation_predictions" ADD CONSTRAINT "deformation_predictions_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deformation_predictions" ADD CONSTRAINT "deformation_predictions_model_bundle_id_fkey" FOREIGN KEY ("model_bundle_id") REFERENCES "model_bundles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_events" ADD CONSTRAINT "alert_events_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_events" ADD CONSTRAINT "alert_events_prediction_id_fkey" FOREIGN KEY ("prediction_id") REFERENCES "deformation_predictions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hitl_review_logs" ADD CONSTRAINT "hitl_review_logs_alert_event_id_fkey" FOREIGN KEY ("alert_event_id") REFERENCES "alert_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Aturan bisnis yang dikunci di tingkat database (BR-01, BR-02, BR-04, BR-06)
ALTER TABLE "sectors"
  ADD CONSTRAINT "chk_sector_code_no_mri" CHECK ("code" IN ('BAB', 'DEL', 'JRA', 'KAL', 'SEL'));

ALTER TABLE "edm_observations"
  ADD CONSTRAINT "chk_edm_distance_range" CHECK ("distance_m" >= 2000 AND "distance_m" <= 9000),
  ADD CONSTRAINT "chk_edm_rate_clip_bound" CHECK ("rate_mm_day" IS NULL OR ("rate_mm_day" >= -100.0 AND "rate_mm_day" <= 100.0));

ALTER TABLE "model_bundles"
  ADD CONSTRAINT "chk_model_regime" CHECK ("regime" IN ('CRISIS_2007_2009', 'REFIT_2007_2010')),
  ADD CONSTRAINT "chk_model_algorithm" CHECK ("algorithm" IN ('SVM_RBF', 'RF', 'XGBOOST'));

ALTER TABLE "deformation_predictions"
  ADD CONSTRAINT "chk_prediction_causal_dates" CHECK ("origin_date" < "target_date"),
  ADD CONSTRAINT "chk_prediction_class" CHECK ("predicted_class" IS NULL OR "predicted_class" IN ('INFLATION', 'NORMAL', 'DEFLATION')),
  ADD CONSTRAINT "chk_prediction_threshold_range" CHECK ("threshold_used" >= 0.10 AND "threshold_used" <= 0.90),
  ADD CONSTRAINT "chk_prediction_prob_bounds" CHECK (
    ("p_inflation" IS NULL OR ("p_inflation" BETWEEN 0 AND 1)) AND
    ("p_normal" IS NULL OR ("p_normal" BETWEEN 0 AND 1)) AND
    ("p_deflation" IS NULL OR ("p_deflation" BETWEEN 0 AND 1))
  );

ALTER TABLE "alert_events"
  ADD CONSTRAINT "chk_alert_status" CHECK ("status" IN ('GENERATED', 'UNDER_REVIEW', 'CONFIRMED', 'DISMISSED', 'ARCHIVED')),
  ADD CONSTRAINT "chk_alert_severity" CHECK ("severity" IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  ADD CONSTRAINT "chk_alert_trigger" CHECK ("trigger_source" IN ('RULE', 'ML', 'BOTH'));

ALTER TABLE "hitl_review_logs"
  ADD CONSTRAINT "chk_hitl_from_status" CHECK ("from_status" IN ('GENERATED', 'UNDER_REVIEW', 'CONFIRMED', 'DISMISSED', 'ARCHIVED')),
  ADD CONSTRAINT "chk_hitl_to_status" CHECK ("to_status" IN ('GENERATED', 'UNDER_REVIEW', 'CONFIRMED', 'DISMISSED', 'ARCHIVED')),
  ADD CONSTRAINT "chk_hitl_rationale_min_len" CHECK (char_length(btrim("rationale")) >= 10);

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "chk_audit_action" CHECK ("action" IN (
    'DATASET_VALIDATED', 'DATASET_INGESTED', 'PREDICTION_EXECUTED', 'ALERT_REVIEWED', 'BACKTEST_REPLAYED', 'REPORT_EXPORTED'
  ));

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Tabel audit_logs bersifat append-only: operasi % tidak diizinkan (BR-06).', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
