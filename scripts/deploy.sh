#!/usr/bin/env bash
#
# One-command deploy of the committed HEAD to the live server.
#
#   npm run deploy            asks for confirmation first
#   npm run deploy -- --yes   no confirmation
#
# Order: checks -> git archive -> upload -> build in /var/www/3D_new (live site
# untouched until here) -> switch folders -> verify -> automatic revert on
# failure. Server-side steps are in scripts/remote-lib.sh.

set -euo pipefail
# shellcheck source=scripts/common.sh
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/common.sh"

ASSUME_YES=0
for arg in "$@"; do
  case "$arg" in
    -y | --yes) ASSUME_YES=1 ;;
    *) fail "noma'lum parametr: $arg" ;;
  esac
done

START_TS=$(date +%s)
WORK_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$WORK_DIR"
  stop_agent
}
trap cleanup EXIT

cd "$(git rev-parse --show-toplevel)"

# 1. Only committed code is deployed --------------------------------------
step "1/7 Git holati tekshirilmoqda"
DIRTY="$(git status --porcelain --untracked-files=no)"
if [ -n "$DIRTY" ]; then
  printf '%s\n' "$DIRTY"
  fail "Commit qilinmagan o'zgarishlar bor. Avval commit qiling (yoki bekor qiling), keyin qayta urinib ko'ring."
fi
COMMIT_SHORT="$(git rev-parse --short HEAD)"
info "   Deploy qilinadi: $(git log -1 --format='%h  %s  (%an, %ad)' --date=format:'%d.%m.%Y %H:%M')"
if UPSTREAM_AHEAD="$(git rev-list --count '@{u}..HEAD' 2>/dev/null)" && [ "$UPSTREAM_AHEAD" != "0" ]; then
  info "   Eslatma: $UPSTREAM_AHEAD ta commit hali push qilinmagan."
fi

if [ "$ASSUME_YES" != 1 ]; then
  read -r -p "   $DEPLOY_HOST ga deploy qilinsinmi? (ha/yo'q): " ANSWER
  case "$ANSWER" in
    ha | Ha | HA | y | Y | yes) ;;
    *) fail "Bekor qilindi." ;;
  esac
fi

# 2. Server reachable with the SSH key, tools present ------------------------
step "2/7 Serverga ulanish tekshirilmoqda"
start_agent
check_ssh
run_remote phase_check

# 3. Archive of HEAD ---------------------------------------------------------
step "3/7 Arxiv tayyorlanmoqda (git archive)"
ARCHIVE="$WORK_DIR/release-$COMMIT_SHORT.tar.gz"
# autocrlf off: the server gets the files with the line endings stored in git.
git -c core.autocrlf=false archive --format=tar.gz -o "$ARCHIVE" HEAD
ARCHIVE_SHA="$(sha256sum "$ARCHIVE" | cut -d' ' -f1)"
info "   $(du -h "$ARCHIVE" | cut -f1)  sha256 ${ARCHIVE_SHA:0:12}..."

# 4. Upload into /var/www/3D_new --------------------------------------------
step "4/7 Arxiv serverga yuklanmoqda"
run_remote phase_prepare
ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" 'cat > /var/www/3D_new/release.tar.gz' <"$ARCHIVE"
info "   yuklandi"

# 5. Build next to the live site --------------------------------------------
step "5/7 Serverda o'rnatish va build (jonli sayt hali o'zgarmaydi)"
if ! run_remote phase_build "$ARCHIVE_SHA"; then
  fail "Build bosqichida to'xtatildi. Jonli sayt o'zgartirilmadi.
       Yangi fayllar tekshirish uchun /var/www/3D_new da qoldi."
fi

# 6. Switch folders, restart, check 127.0.0.1:3010 ---------------------------
step "6/7 Almashtirish: pm2 stop -> uploads nusxasi -> papkalar -> pm2 restart"
set +e
run_remote phase_switch
SWITCH_RC=$?
set -e
case "$SWITCH_RC" in
  0) ;;
  2) fail "Yangi versiya serverda javob bermadi, oldingi versiya avtomatik qaytarildi.
       Muvaffaqiyatsiz versiya /var/www/3D_new da. Serverda: pm2 logs 3d" ;;
  *) fail "Almashtirish bosqichida xato (kod $SWITCH_RC). Holatni tekshiring: pm2 status, ls /var/www" ;;
esac

# 7. Public check through nginx/HTTPS ----------------------------------------
step "7/7 $PUBLIC_URL tekshirilmoqda"
if ! check_public; then
  info "   Sayt tashqaridan javob bermadi - oldingi versiya qaytarilmoqda"
  if run_remote phase_revert; then
    fail "Deploy muvaffaqiyatsiz: $PUBLIC_URL javob bermadi. Oldingi versiya qaytarildi."
  fi
  fail "Deploy muvaffaqiyatsiz va oldingi versiyani qaytarishda ham xato bo'ldi! Serverda tekshiring: pm2 status, pm2 logs 3d"
fi

ELAPSED=$(($(date +%s) - START_TS))
printf '\nNATIJA: Muvaffaqiyatli deploy qilindi.\n'
printf '   Commit:  %s\n' "$(git log -1 --format='%h  %s')"
printf '   Sayt:    %s\n' "$PUBLIC_URL"
printf '   Vaqt:    %d daqiqa %d soniya\n' $((ELAPSED / 60)) $((ELAPSED % 60))
printf '   Qaytarish kerak bo'"'"'lsa: npm run rollback\n'
