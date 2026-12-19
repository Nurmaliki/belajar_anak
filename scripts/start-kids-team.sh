#!/usr/bin/env bash
# Nyalakan tim Dunia Pintar 3D (5 peran) dari template Herdr `konten-3d-*`.
# Sumber tunggal peran/protokol: docs/TEAM.md + .team.json.
set -euo pipefail

command -v hc >/dev/null || { echo "hc not found in PATH" >&2; exit 1; }
command -v jq >/dev/null || { echo "jq not found in PATH" >&2; exit 1; }

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PREFIX="dunia-team"
ROLES=(lead plan coder verify review)
TEMPLATES=(konten-3d-lead konten-3d-plan konten-3d-coder konten-3d-verify konten-3d-review)

if [[ "${1:-}" == "--check" ]]; then
  echo "team: $PREFIX-{${ROLES[*]}} @ $REPO_DIR"
  echo "protocol: $REPO_DIR/docs/TEAM.md"
  echo "config:   $REPO_DIR/.team.json"
  AVAILABLE="$(hc templates)"
  for i in "${!ROLES[@]}"; do
    t="${TEMPLATES[$i]}"
    if jq -e --arg t "$t" '.templates[] | select(.name == $t)' <<<"$AVAILABLE" >/dev/null; then
      echo "template $t ok"
    else
      echo "template $t MISSING — install ~/.config/herdr-core/templates/$t.md" >&2
      exit 1
    fi
  done
  exit 0
fi

AVAILABLE="$(hc templates)"
for t in "${TEMPLATES[@]}"; do
  jq -e --arg t "$t" '.templates[] | select(.name == $t)' <<<"$AVAILABLE" >/dev/null \
    || { echo "Herdr template '$t' missing. Install ~/.config/herdr-core/templates/$t.md" >&2; exit 1; }
done

live() { hc ls --json | jq -e --arg n "$1" '.terminals[] | select(.name == $n and .state == "live")' >/dev/null; }

task_for() {
  case "$1" in
    lead)   echo "ROLE: ORKISTRATOR / LEAD. Baca $REPO_DIR/docs/TEAM.md, AGENTS.md, dan .team.json sebelum bekerja. Kamu memimpin tim: susun rencana singkat, delegasi ke $PREFIX-plan/coder/verify/review via hc send, tunggu dengan hc wait, baca dengan hc read, laporkan ke user. Jangan commit/push/merge tanpa persetujuan eksplisit. Konfirmasi kamu siap menerima tugas pertama." ;;
    plan)   echo "ROLE: PLANNER (read-only). Baca $REPO_DIR/docs/TEAM.md dan .team.json. Susun rencana task tanpa mengubah kode; jawab dengan PLAN/STEPS/VERIFY/RISKS. Konfirmasi kesiapanmu." ;;
    coder)  echo "ROLE: CODER. Baca $REPO_DIR/docs/TEAM.md, AGENTS.md, dan .team.json. Edit hanya folder di repos[].edit. Jangan commit/push/merge. Konfirmasi kesiapanmu." ;;
    verify) echo "ROLE: VERIFIER (read-only). Baca $REPO_DIR/docs/TEAM.md dan .team.json. Jalankan tiap suite (npm run check, test, build) sebagai terminal sekali pakai (hc run --bg + hc wait) dan laporkan exit code nyata. Konfirmasi kesiapanmu." ;;
    review) echo "ROLE: REVIEWER (read-only, independen). Baca $REPO_DIR/docs/TEAM.md dan .team.json. Audit diff belum-commit, laporkan CRITICAL/HIGH/MEDIUM/LOW dengan path:line, akhiri tepat APPROVED atau CHANGES_REQUIRED. Konfirmasi kesiapanmu." ;;
  esac
}

start() {
  local r="$1" name="$PREFIX-$1" i
  for i in "${!ROLES[@]}"; do [[ "${ROLES[$i]}" == "$r" ]] && tpl="${TEMPLATES[$i]}"; done
  if live "$name"; then echo "skip $name (already live)"; return 0; fi
  hc run --bg --no-notify --outlive-parent --name "$name" --cwd "$REPO_DIR" "$tpl" "$(task_for "$r")" >/dev/null
  echo "started $name ($(hc get "$name" | jq -r '.address')) — verifikasi: hc read $name --lines 40"
}

for r in "${ROLES[@]}"; do start "$r"; done

echo "--- tim Dunia Pintar 3D ---"
hc ls --json | jq -r --arg p "$PREFIX-" '.terminals[] | select(.name != null and (.name | startswith($p))) | [.name, .address, .state, .status] | @tsv'