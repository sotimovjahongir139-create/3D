#!/usr/bin/env bash
#
# Swap the previous release (/var/www/3D_old) back live and restart PM2.
# Running it a second time switches back again (the two folders trade places).
#
#   npm run rollback            asks for confirmation first
#   npm run rollback -- --yes   no confirmation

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
trap stop_agent EXIT

if [ "$ASSUME_YES" != 1 ]; then
  read -r -p "$DEPLOY_HOST da oldingi versiya (/var/www/3D_old) qaytarilsinmi? (ha/yo'q): " ANSWER
  case "$ANSWER" in
    ha | Ha | HA | y | Y | yes) ;;
    *) fail "Bekor qilindi." ;;
  esac
fi

step "1/3 Serverga ulanish tekshirilmoqda"
start_agent
check_ssh
run_remote phase_check

step "2/3 Oldingi versiya qaytarilmoqda"
if ! run_remote phase_rollback; then
  fail "Rollback muvaffaqiyatsiz. Serverda tekshiring: pm2 status, pm2 logs 3d, ls /var/www"
fi

step "3/3 $PUBLIC_URL tekshirilmoqda"
if ! check_public; then
  fail "Rollback bajarildi, lekin $PUBLIC_URL javob bermadi. Serverda tekshiring: pm2 logs 3d"
fi

printf '\nNATIJA: Oldingi versiya qaytarildi va ishlayapti.\n'
printf '   Sayt: %s\n' "$PUBLIC_URL"
printf '   Yana almashtirish uchun: npm run rollback\n'
