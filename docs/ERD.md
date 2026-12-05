# ERD MyDompet

Diagram draw.io: [docs/ERD.drawio](./ERD.drawio)

Cara membuka:

- Buka https://app.diagrams.net/
- Pilih `File` → `Open From` → `Device`, lalu pilih `docs/ERD.drawio`.
- Atau drag file `ERD.drawio` langsung ke kanvas draw.io.

## Scope

ERD ini mencakup skema Supabase `public`, tabel Auth yang dipakai sebagai `user_id`, dan Storage `avatars`. AsyncStorage, state UI, dan konfigurasi aplikasi tidak dimasukkan.

Sumber skema:

- `supabase/migrations/0002_transactions.sql:4` — `transactions`
- `supabase/migrations/0003_categories_budgets.sql:5` — `categories`
- `supabase/migrations/0003_categories_budgets.sql:44` — `budgets`
- `supabase/migrations/0004_ai_chat.sql:3` — `chat_sessions`
- `supabase/migrations/0004_ai_chat.sql:11` — `chat_messages`
- `supabase/migrations/0005_goals.sql:4` — `financial_goals`
- `supabase/migrations/0006_profile_avatar_income.sql:4` — `profiles.avatar_url`, `profiles.income_history`
- `supabase/migrations/0006_profile_avatar_income.sql:8` — bucket `avatars`
- `supabase/migrations/0007_unique_profile_email.sql:5` — unique `lower(email)` pada `profiles`
- `supabase/migrations/0008_notifications.sql:5` — `push_tokens`
- `supabase/migrations/0008_notifications.sql:31` — `notifications`
- `supabase/migrations/0009_custom_categories.sql:1` — kategori kustom per user
- `supabase/migrations/0010_occupation_irt.sql:16` — constraint `occupation`
- `src/context/auth-context.tsx:84` — kolom `profiles` yang dipakai aplikasi

Catatan: tidak ada file `supabase/migrations/0001_*.sql` dan tidak ada DDL pembuat `public.profiles` di repo. Kolom `profiles` pada ERD dirangkum dari pemakaian di kode dan alter table pada migrasi berikutnya.

## Entitas

| Entitas | Keterangan |
| --- | --- |
| `auth.users` | Pengguna Supabase Auth; bukan tabel yang dibuat aplikasi. |
| `public.profiles` | Profil 1:1 dengan `auth.users`. |
| `public.categories` | Kategori global (`user_id = NULL`) atau kustom (`user_id` terisi). |
| `public.transactions` | Pemasukan/pengeluaran, opsional terhubung ke kategori. |
| `public.budgets` | Limit bulanan per user dan kategori. |
| `public.financial_goals` | Target tabungan/user. |
| `public.chat_sessions` | Sesi chat AI per user. |
| `public.chat_messages` | Pesan dalam sesi chat. |
| `public.push_tokens` | Token notifikasi push per user. |
| `public.notifications` | Riwayat notifikasi dengan dedupe per user. |
| `storage.buckets` / `storage.objects` | Bucket publik `avatars`; objek difolder dengan `{user_id}/...`. |

## Relasi

- `auth.users` 1 — 0..1 `public.profiles` via `profiles.id`.
- `auth.users` 1 — N `public.transactions`, `public.budgets`, `public.financial_goals`, `public.chat_sessions`, `public.push_tokens`, `public.notifications`.
- `auth.users` 1 — 0..N `public.categories` untuk kategori kustom.
- `public.categories` 1 — 0..N `public.transactions` via `transactions.category_id` (`SET NULL`).
- `public.categories` 1 — N `public.budgets` via `budgets.category_id` (`CASCADE`).
- `public.chat_sessions` 1 — N `public.chat_messages` via `chat_messages.session_id` (`CASCADE`).
- `storage.buckets` 1 — N `storage.objects` via `objects.bucket_id`.
- Relasi logis: `profiles.avatar_url` mengacu ke public URL objek di bucket `avatars`; RLS Storage membatasi tulis/update/delete ke folder `{auth.uid()}/...`.

## Catatan RLS

- Tabel user `transactions`, `budgets`, `financial_goals`, `chat_sessions`, `chat_messages`, `push_tokens`, dan `notifications` memakai `auth.uid()` sebagai pemilik.
- `categories` dapat dibaca publik untuk baris global; baris kustom hanya untuk pemiliknya.
- `avatars` dapat dibaca publik, tetapi hanya pemilik folder yang boleh menulis, mengubah, atau menghapus objek.
- `supabase/functions/delete-account/index.ts:39` menghapus objek avatar, lalu `profiles`, lalu user Auth.
