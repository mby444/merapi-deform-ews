# MerapiDeform EWS — aplikasi web

Repositori **privat**. Data BPPTKG tidak boleh di-commit: `artifacts/`, `.env`, `*.csv`, dan `*.pkl` diabaikan Git.

## Menjalankan

1. Di repositori riset: `python scripts/export_web_bundle.py` (menulis `web/artifacts/`).
2. Salin `.env.example` menjadi `.env`, isi kata sandi.
3. `docker compose up -d --build`
4. Web: http://localhost:3000 — dokumentasi ML API: http://localhost:8000/docs

## Pengujian

- ML API: `docker compose run --rm --build ml-api-test`
- Web: `cd apps/web && npm test && npm run typecheck`

## Pemicu peringatan

`ALERT_TRIGGER=rule` (baku): tiket terbit bila laju sektor `< -2.0 mm/hari`; probabilitas ML hanya pendukung.
