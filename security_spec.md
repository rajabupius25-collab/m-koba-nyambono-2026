# M-KOBA Nyambono (NYASECO) — Security Specification

## 1. Data Invariants
1. **No Private Financial Data or PINs in Public Collections**: Member PINs, loan debts, payment amounts, fines, and base64 passport photos are strictly excluded from public Firestore collections (`announcements`, `publicFeed`, `minutes`, `calendar`, `groupSettings`).
2. **Leader-Only Broadcast Writes**: Only verified Google-authenticated leaders (bootstrapped admin email `rajabupius25@gmail.com` with `email_verified == true` OR listed in `/admins/{uid}`) may create, update, or delete announcements, feed entries, minutes, calendar events, or the constitution.
3. **Public Read Scope**: Every `allow list` query on broadcast collections enforces `resource.data.isPublic == true`.
4. **Strict Keys, Types, and Sizes**: Every `create` verifies `hasAll` + `hasOnly` keys, regex-safe IDs (`^[a-zA-Z0-9_\-]+$`), bounded string lengths, valid enums, `authorUid == request.auth.uid`, and server timestamps (`request.time`).
5. **Immutable Audit Fields**: `authorUid` and `createdAt` can never be mutated on update.
6. **PII Isolation on `/admins/{uid}`**: Admin emails are readable only by the matching user (`request.auth.uid == uid`) or the bootstrapped chairperson (`rajabupius25@gmail.com` verified).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated announcement create**: Anonymous user attempts `create` on `/announcements/a1`.
2. **Non-admin verified user create**: Signed-in non-leader attempts `create` on `/announcements/a2`.
3. **Email spoofing**: User claims `email: "rajabupius25@gmail.com"` with `email_verified: false`.
4. **Shadow field injection**: Leader includes `extraFlag: true` in announcement payload.
5. **Identity spoofing**: Leader sets `authorUid: "someone-else"` instead of `request.auth.uid`.
6. **Oversized body DoS**: Leader submits a 50KB `body` string (exceeds `2000` char limit).
7. **ID poisoning**: Attack creates document at `/announcements/` with a 150-char or symbol-filled ID.
8. **Invalid enum category**: Announcement passes `category: "Spam"` instead of `['Taarifa', 'Kikao', 'Malipo', 'Dharura']`.
9. **Client timestamp forgery**: Announcement passes a past/future `createdAt` instead of `request.time`.
10. **Immutable field mutation**: Update attempts to change `createdAt` or `authorUid` on `/announcements/a1`.
11. **Value poisoning on update**: Update changes `pinned: "yes"` (string instead of boolean) or `title` to empty string.
12. **Blanket scraping of `/admins`**: Non-admin attempts `list` on `/admins` to collect leader emails.
