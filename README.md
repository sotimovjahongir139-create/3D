# Ishlab chiqarish nazorati

Internal production tracking tool: 3D -> Qolip -> Sotuv pipeline.

## Stack

Next.js 14 (App Router) + TypeScript, PostgreSQL + Prisma, Tailwind CSS, NextAuth (Credentials).

## Local setup

1. Postgres must be running and reachable at the URL in `.env` (`DATABASE_URL`).
2. Install deps: `npm install`
3. Push schema: `npx prisma db push`
4. Seed demo data + users: `npm run seed`
5. Run dev server: `npm run dev`

## Seeded accounts (password: `parol123` for all)

| login | role |
|---|---|
| admin | admin |
| 3d | dept_3d |
| mold | dept_mold |
| sales | dept_sales |

## Notes

- Business rule: only `admin` can set/change an item's deadline (`PATCH /api/items/:id/deadline`), enforced server-side, not just hidden in the UI.
- Advancing a stage (`POST /api/items/:id/finish`) clears the deadline — admin sets a new one for the next stage.
- All user-facing UI text is Uzbek (Latin script). Code stays in English.

## Deploy (jonli saytga chiqarish)

Sayt: https://3d.arkon-group.uz — server `root@169.58.229.17`, papka `/var/www/3D`, PM2 jarayoni `3d` (port 3010).

### npm run deploy

```
npm run deploy            # tasdiqlash so'raladi
npm run deploy -- --yes   # tasdiqlashsiz
```

PowerShell yoki Git Bash dan ishlaydi (skript Git Bash ni o'zi topadi). Faqat **commit qilingan** kod (HEAD) chiqariladi:

1. Commit qilinmagan o'zgarish bo'lsa — to'xtaydi; qaysi commit chiqarilishini ko'rsatadi.
2. SSH ulanishini va serverdagi `node`, `npm`, `pm2` ni tekshiradi.
3. `git archive` bilan HEAD dan `.tar.gz` yasaydi.
4. Arxivni `/var/www/3D_new` ga yuklaydi (sha256 bilan tekshiradi).
5. `/var/www/3D_new` da: arxivni ochadi, `prisma/schema.prisma` ni jonli sayt bilan solishtiradi (farq bo'lsa — to'xtaydi), jonli `.env` ni nusxalaydi, `npm ci` va `npm run build`. Xato bo'lsa — to'xtaydi, **jonli sayt o'zgarmaydi**.
6. `pm2 stop 3d` → jonli `public/uploads` yangi papkaga nusxalanadi → eski `/var/www/3D_old` o'chiriladi → `3D` → `3D_old`, `3D_new` → `3D` → `pm2 restart 3d`.
7. Serverda `127.0.0.1:3010` va tashqaridan `https://3d.arkon-group.uz` tekshiriladi. Javob bo'lmasa — oldingi versiya **avtomatik qaytariladi**.

Skript serverda faqat `/var/www/3D`, `/var/www/3D_new`, `/var/www/3D_old` papkalariga tegadi. `.env` va `public/uploads` har doim saqlanadi.

### npm run rollback

```
npm run rollback            # tasdiqlash so'raladi
npm run rollback -- --yes
```

Oldingi versiyani (`/var/www/3D_old`) qaytaradi va `pm2 restart 3d` qiladi. Shu orada yuklangan rasmlar va joriy `.env` ham o'tkaziladi. Yana bir marta ishga tushirilsa — qaytadan yangi versiyaga o'tadi.

### SSH kalitni sozlash (bir marta)

Skript parol so'ramaydi — faqat SSH kalit bilan ishlaydi. Git Bash da:

```
ls ~/.ssh/id_ed25519.pub || ssh-keygen -t ed25519 -C "3d-deploy"
ssh-copy-id -i ~/.ssh/id_ed25519.pub root@169.58.229.17
ssh -o PasswordAuthentication=no root@169.58.229.17 "echo ulandi"
```

`ssh-copy-id` server parolini bir marta **o'z terminalingizda** so'raydi. Oxirgi buyruq parolsiz `ulandi` deb chiqarsa — tayyor.

### Muhim

- Prisma sxemasi o'zgargan bo'lsa, deploy to'xtaydi: avval bazani yangilang, keyin deploy qiling.
- Build xatosida yangi fayllar tekshirish uchun `/var/www/3D_new` da qoladi.
- Serverdagi holat: `pm2 status`, `pm2 logs 3d`.
