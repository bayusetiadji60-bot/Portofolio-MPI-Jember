# Security Specification & Payload Invariants (Galeri MPI)

## Data Invariants
1. Dokumen `/works/{workId}` hanya dapat dibuat, diubah, atau dihapus oleh admin dengan email terverifikasi (`isAdmin()`).
2. Dokumen `/workStats/{workId}` tidak dapat dibuat untuk `workId` yang tidak ada di `/works/{workId}` (`exists()` check).
3. Pengunjung publik hanya dapat menambah `clicks` tepat `+1` pada `/workStats/{workId}` dan tidak dapat mengubah isi karya di `/works/{workId}` maupun membuat field liar (shadow fields).
4. Daftar `/admins/{adminEmail}` tidak dapat dibaca secara massal (`list`) oleh non-admin; pengguna terautentikasi hanya dapat memeriksa dokumen miliknya sendiri.
5. Semua field string memiliki batasan `.size()`, ID dokumen divalidasi dengan regex `^[a-zA-Z0-9_\-]+$`, dan timestamp memakai `request.time`.

## Adversarial Test Payloads
1. Unauthenticated write to `/works/{workId}` -> DENIED
2. Authenticated non-admin write to `/works/{workId}` -> DENIED
3. Spoofed admin email with `email_verified: false` -> DENIED
4. Shadow field injection (`isFeatured: true`) on `/works/{workId}` -> DENIED
5. Oversized `title` (> 160 chars) or `description` (> 1000 chars) -> DENIED
6. Non-HTTP(S) `appUrl` (`javascript:alert(1)`) -> DENIED
7. Invalid `workId` path poisoning (`../admin` or > 128 chars) -> DENIED
8. `autoLabels` array exceeding 6 items or containing non-string element -> DENIED
9. Public update on `/workStats/{workId}` jumping `clicks` by +100 -> DENIED
10. Public `create` on `/workStats/{workId}` for non-existent workId -> DENIED
11. Non-admin `list` query on `/admins` -> DENIED
12. Modifying immutable `createdAt` or `createdByUid` on `/works/{workId}` update -> DENIED
