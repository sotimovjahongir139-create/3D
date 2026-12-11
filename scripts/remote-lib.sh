# shellcheck shell=bash
#
# Server-side logic for deploy.sh / rollback.sh.
#
# This file is NOT run on this PC. The local scripts stream it to the server
# over SSH ("bash -s") followed by one line that calls a single phase_*
# function. Everything it touches is limited to these three folders:
#
#   /var/www/3D       live site (PM2 process "3d", port 3010)
#   /var/www/3D_new   staging folder for the release being built
#   /var/www/3D_old   previous release, kept for rollback
#
# Deletion only goes through safe_rm, which refuses any other path.

set -Eeuo pipefail

APP=/var/www/3D
NEW=/var/www/3D_new
OLD=/var/www/3D_old
PM2_NAME=3d
PORT=3010

say() { printf '   [server] %s\n' "$*"; }
die() { printf '   [server] XATO: %s\n' "$*" >&2; exit 1; }

safe_rm() {
  case "$1" in
    *..*) die "noto'g'ri yo'l: $1" ;;
    /var/www/3D_new | /var/www/3D_new/* | /var/www/3D_old | /var/www/3D_old/*) rm -rf -- "$1" ;;
    *) die "ruxsat etilmagan yo'lni o'chirishga urinish: $1" ;;
  esac
}

# A non-interactive SSH shell may not have node/npm/pm2 on PATH when they were
# installed with nvm, so load nvm if needed and check every tool up front.
load_tools() {
  if ! command -v npm >/dev/null 2>&1 || ! command -v pm2 >/dev/null 2>&1; then
    export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
    if [ -s "$NVM_DIR/nvm.sh" ]; then
      # shellcheck disable=SC1091
      . "$NVM_DIR/nvm.sh" >/dev/null
    fi
  fi
  local t
  for t in node npm pm2 curl tar sha256sum diff; do
    command -v "$t" >/dev/null 2>&1 || die "serverda '$t' topilmadi (PATH)"
  done
}

# Polls the app directly on the server (bypassing nginx) for up to ~60s.
check_local() {
  local code="" i
  for i in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:$PORT/login" || true)
    case "$code" in
      2?? | 3??)
        say "127.0.0.1:$PORT javob berdi (HTTP $code)"
        return 0
        ;;
    esac
    sleep 2
  done
  [ -n "$code" ] || code="yo'q"
  say "127.0.0.1:$PORT javob bermadi (oxirgi kod: $code)"
  return 1
}

# Puts $OLD back live. The release that was live moves to $NEW (kept there so
# it can be inspected or re-activated). Uploads made while it was live and the
# current .env are carried over, so nothing users uploaded is lost.
swap_to_old() {
  [ -d "$OLD" ] || die "$OLD topilmadi - qaytariladigan oldingi versiya yo'q"
  [ -d "$APP" ] || die "$APP topilmadi"
  safe_rm "$NEW"
  pm2 stop "$PM2_NAME" >/dev/null
  if [ -d "$APP/public/uploads" ]; then
    mkdir -p "$OLD/public/uploads"
    # merge: add files that are missing in $OLD, never overwrite existing ones
    tar -C "$APP/public/uploads" -cf - . | tar -C "$OLD/public/uploads" -xf - --skip-old-files
  fi
  if [ -f "$APP/.env" ]; then
    cp -p "$APP/.env" "$OLD/.env"
  fi
  mv "$APP" "$NEW"
  mv "$OLD" "$APP"
  pm2 restart "$PM2_NAME" >/dev/null || true
}

# ---------------------------------------------------------------- phases ---

phase_check() {
  load_tools
  [ -d "$APP" ] || die "$APP topilmadi"
  [ -f "$APP/.env" ] || die "$APP/.env topilmadi"
  pm2 describe "$PM2_NAME" >/dev/null 2>&1 || die "PM2 da '$PM2_NAME' jarayoni topilmadi"
  say "ulanish va asboblar joyida (node $(node -v))"
}

phase_prepare() {
  safe_rm "$NEW"
  mkdir -p "$NEW"
  say "$NEW tayyorlandi"
}

# $1 = expected sha256 of release.tar.gz
phase_build() {
  local expected_sha="$1"
  load_tools
  cd "$NEW"

  echo "$expected_sha  release.tar.gz" | sha256sum -c --quiet - || die "arxiv yetib kelmadi yoki buzilgan (sha256 mos emas)"
  tar -xzf release.tar.gz
  rm -f release.tar.gz
  say "arxiv ochildi"

  # Line endings are ignored: the live copy may have been uploaded from Windows.
  [ -f "$APP/prisma/schema.prisma" ] || die "jonli saytda prisma/schema.prisma yo'q - solishtirib bo'lmaydi"
  if ! diff -q <(tr -d '\r' <"$APP/prisma/schema.prisma") <(tr -d '\r' <"$NEW/prisma/schema.prisma") >/dev/null; then
    diff -u <(tr -d '\r' <"$APP/prisma/schema.prisma") <(tr -d '\r' <"$NEW/prisma/schema.prisma") | head -40 || true
    die "prisma/schema.prisma o'zgargan. Avval ma'lumotlar bazasini yangilang (prisma db push / migratsiya), keyin qayta deploy qiling. Jonli sayt o'zgartirilmadi."
  fi
  say "prisma sxemasi o'zgarmagan"

  cp -p "$APP/.env" "$NEW/.env"
  say ".env nusxalandi"

  # npm/next/prisma caches go to a HOME inside the release folder, so the
  # build writes nothing outside /var/www/3D*. The cache is carried over from
  # the live release to keep installs fast.
  if [ -d "$APP/.deploy-home" ]; then
    cp -a "$APP/.deploy-home" "$NEW/.deploy-home"
  else
    mkdir -p "$NEW/.deploy-home"
  fi
  export HOME="$NEW/.deploy-home" NEXT_TELEMETRY_DISABLED=1

  say "npm ci ..."
  npm ci --no-audit --no-fund || die "npm ci muvaffaqiyatsiz. Jonli sayt o'zgartirilmadi."
  say "npm run build ..."
  npm run build || die "build muvaffaqiyatsiz. Jonli sayt o'zgartirilmadi."
  [ -d "$NEW/.next" ] || die "build natijasi (.next) topilmadi. Jonli sayt o'zgartirilmadi."
  say "build tayyor"
}

# Exit 0 = new release is live and answering; 2 = it did not answer and the
# previous release was put back; anything else = error.
phase_switch() {
  load_tools
  [ -d "$NEW/.next" ] || die "$NEW da tayyor build yo'q"

  # Until both renames are done, any error puts the live folder back.
  switch_failed() {
    say "almashtirishda xato - jonli papka tiklanmoqda"
    if [ ! -d "$APP" ] && [ -d "$OLD" ]; then mv "$OLD" "$APP"; fi
    pm2 restart "$PM2_NAME" >/dev/null || true
  }
  trap switch_failed ERR

  pm2 stop "$PM2_NAME" >/dev/null
  say "pm2 stop $PM2_NAME"
  safe_rm "$NEW/public/uploads"
  mkdir -p "$NEW/public"
  if [ -d "$APP/public/uploads" ]; then
    cp -a "$APP/public/uploads" "$NEW/public/uploads"
  else
    mkdir -p "$NEW/public/uploads"
  fi
  say "public/uploads nusxalandi"
  safe_rm "$OLD"
  mv "$APP" "$OLD"
  mv "$NEW" "$APP"
  trap - ERR
  say "papkalar almashtirildi"

  pm2 restart "$PM2_NAME" >/dev/null || true
  say "pm2 restart $PM2_NAME"
  if check_local; then
    return 0
  fi

  say "yangi versiya javob bermadi - oldingi versiya qaytarilmoqda"
  swap_to_old
  check_local || die "oldingi versiya ham javob bermadi! Serverda 'pm2 logs $PM2_NAME' ni tekshiring."
  exit 2
}

# Used by deploy.sh when the public URL check fails after a successful switch.
phase_revert() {
  load_tools
  swap_to_old
  check_local || die "oldingi versiya ham javob bermadi! Serverda 'pm2 logs $PM2_NAME' ni tekshiring."
  say "oldingi versiya qaytarildi; muvaffaqiyatsiz versiya $NEW da qoldi"
}

phase_rollback() {
  load_tools
  swap_to_old
  # The release that was live becomes the new "old", so running rollback a
  # second time switches back again.
  mv "$NEW" "$OLD"
  check_local || die "qaytarilgan versiya javob bermadi! Serverda 'pm2 logs $PM2_NAME' ni tekshiring."
}
