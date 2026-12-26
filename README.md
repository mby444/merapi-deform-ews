# MerapiDeform EWS — aplikasi web

Repositori **privat**. Data BPPTKG tidak boleh di-commit: `artifacts/`, `.env`, `*.csv`, dan `*.pkl` diabaikan Git.

## Menjalankan

1. Di repositori riset: `python scripts/export_web_bundle.py` (menulis `web/artifacts/`).
2. Salin `.env.example` menjadi `.env`, isi kata sandi.
3. `docker compose up -d --build`
4. Web: http://127.0.0.1:3000 — dokumentasi API: http://127.0.0.1:3000/docs (layanan ML: http://127.0.0.1:8000/docs)

Di Windows gunakan `127.0.0.1`, bukan `localhost`, pada `DATABASE_URL`: setiap koneksi baru lewat `localhost`
tertunda sekitar 2 detik.

## Halaman

| Rute | Isi |
|---|---|
| `/` | Kartu 5 sektor untuk satu tanggal data, prediksi operasional |
| `/sectors/[code]` | Laju 7 hari, P(inflasi), perubahan jarak, simulasi ambang |
| `/alerts` | Verifikasi tiket oleh analis |
| `/ingestion` | Periksa dan simpan CSV (`date, reflector, distance` dalam meter) |
| `/models` | Registri, replay 2010 dan 2011–2013, ekspor |
| `/audit` | Jejak audit (hanya tambah) |

Tidak ada login: pemilih peran hanya mengisi jejak audit. Jangan membuka layanan di luar `127.0.0.1`.

## Pengujian

- ML API: `docker compose run --rm --build ml-api-test`
- Web: `cd apps/web && npm test && npm run typecheck && npm run lint` (perlu `docker compose up -d`; memakai database
  terpisah `merapideform_test`)

| Kasus uji | Berkas |
|---|---|
| TC-01 (unggah CSV) | `apps/web/tests/csv-ingest.test.ts`, `ingest.test.ts` |
| TC-02 (kausal), TC-03 (kesetaraan probabilitas) | `services/ml-api/tests/test_predict.py`, `apps/web/tests/alerts.test.ts` |
| TC-04 (pemicu), TC-05, TC-06 (verifikasi), TC-10 (rollback) | `apps/web/tests/alerts.test.ts` |
| TC-07 (replay sama dengan laporan) | `services/ml-api/tests/test_replay.py`, `apps/web/tests/models.test.ts` |
| TC-08 (DEL N/A) | `apps/web/tests/models.test.ts`, `reports.test.ts` |
| TC-09 (ekspor, ≤ 2 detik) | `apps/web/tests/reports.test.ts`, `services/ml-api/tests/test_performance.py` |

## Pemicu peringatan

`ALERT_TRIGGER=rule` (baku): tiket terbit bila laju sektor `< -2.0 mm/hari`; probabilitas ML hanya pendukung.
