-- NFR-03: setiap prediksi mencatat versi fitur yang dipakai.
ALTER TABLE "deformation_predictions" ADD COLUMN "feature_version" VARCHAR(32) NOT NULL DEFAULT 'edm-measured-v1';
