# shellcheck shell=bash
#
# Local helpers shared by deploy.sh and rollback.sh (run on this PC, in Git
# Bash). Server-side logic lives in remote-lib.sh.

set -euo pipefail

# Git Bash rewrites arguments that look like POSIX paths (e.g. /var/www/3D)
# into Windows paths before handing them to programs. Turn that off so remote
# paths reach the server unchanged.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL='*'

DEPLOY_HOST="${DEPLOY_HOST:-root@169.58.229.17}"
PUBLIC_URL="${PUBLIC_URL:-https://3d.arkon-group.uz}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Key-only authentication: ssh fails instead of ever asking for the server
# password. (If the key has a passphrase, it is asked once, below.)
SSH_OPTS=(
  -o ConnectTimeout=15
  -o ServerAliveInterval=30
  -o PreferredAuthentications=publickey
  -o PasswordAuthentication=no
  -o KbdInteractiveAuthentication=no
)

info() { printf '%s\n' "$*"; }
step() { printf '\n==> %s\n' "$*"; }
fail() {
  printf '\nXATO: %s\n' "$*" >&2
  exit 1
}

# Start an ssh-agent for this run if none is running, so a passphrase-protected
# key is unlocked once instead of on every ssh call. Killed again on exit.
AGENT_STARTED=0
start_agent() {
  if [ -z "${SSH_AUTH_SOCK:-}" ] && command -v ssh-agent >/dev/null 2>&1; then
    eval "$(ssh-agent -s)" >/dev/null
    AGENT_STARTED=1
    ssh-add >/dev/null || true
  fi
}
stop_agent() {
  if [ "$AGENT_STARTED" = 1 ]; then
    ssh-agent -k >/dev/null 2>&1 || true
  fi
}

check_ssh() {
  if ! ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" true </dev/null; then
    fail "Serverga SSH kalit orqali ulanib bo'lmadi ($DEPLOY_HOST).
       README dagi \"SSH kalitni sozlash\" bo'limiga qarang."
  fi
}

# run_remote <phase_function> [args...]
# Streams remote-lib.sh plus one call line to "bash -s" on the server. The
# phase runs with stdin from /dev/null so npm/pm2 cannot swallow the script.
run_remote() {
  local phase="$1"
  shift
  {
    cat "$SCRIPT_DIR/remote-lib.sh"
    printf '\n%s "$@" </dev/null\n' "$phase"
  } | ssh "${SSH_OPTS[@]}" "$DEPLOY_HOST" bash -s -- "$@"
}

# Checks the site through nginx/HTTPS from this PC.
check_public() {
  local code="" i
  for i in 1 2 3 4 5 6; do
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 "$PUBLIC_URL/login" || true)
    case "$code" in
      2?? | 3??)
        info "   $PUBLIC_URL javob berdi (HTTP $code)"
        return 0
        ;;
    esac
    sleep 3
  done
  info "   $PUBLIC_URL javob bermadi (oxirgi kod: ${code:-000})"
  return 1
}
