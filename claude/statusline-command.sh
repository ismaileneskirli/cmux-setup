#!/usr/bin/env bash
# Claude Code status line
# Fields: model name | context % used | 5-hour API remaining | git branch

input=$(cat)

# Keep a minimal, token-free cache for the cmux usage dashboard. Claude Code
# supplies these fields to status-line scripts after each API response.
dashboard_cache_dir="${XDG_CACHE_HOME:-$HOME/.cache}/cmux-dashboard"
if command -v jq >/dev/null 2>&1; then
  mkdir -p "$dashboard_cache_dir"
  umask 077
  dashboard_tmp=$(mktemp "$dashboard_cache_dir/claude.json.XXXXXX")
  if printf '%s' "$input" | jq -c --argjson updated_at "$(date +%s)" \
    '{updated_at: $updated_at, rate_limits: (.rate_limits // {})}' > "$dashboard_tmp"; then
    mv "$dashboard_tmp" "$dashboard_cache_dir/claude.json"
  else
    rm -f "$dashboard_tmp"
  fi

  # Keep per-surface session metrics so cmux can show details for whichever
  # Claude terminal is focused. Only display metadata is cached.
  dashboard_surface_id="${CMUX_SURFACE_ID:-}"
  if [ -n "$dashboard_surface_id" ]; then
    dashboard_sessions_dir="$dashboard_cache_dir/claude-sessions"
    mkdir -p "$dashboard_sessions_dir"
    dashboard_session_tmp=$(mktemp "$dashboard_sessions_dir/session.XXXXXX")
    if printf '%s' "$input" | jq -c \
      --arg surface_id "$dashboard_surface_id" \
      --argjson updated_at "$(date +%s)" \
      '{
        updated_at: $updated_at,
        surface_id: $surface_id,
        session_id,
        transcript_path,
        model,
        effort,
        context_window,
        cost: {
          total_cost_usd: (.cost.total_cost_usd // null),
          total_duration_ms: (.cost.total_duration_ms // null)
        }
      }' > "$dashboard_session_tmp"; then
      mv "$dashboard_session_tmp" "$dashboard_sessions_dir/$dashboard_surface_id.json"
    else
      rm -f "$dashboard_session_tmp"
    fi
  fi
fi

model=$(echo "$input" | jq -r '.model.display_name // "unknown model"')

used_pct=$(echo "$input" | jq -r '.context_window.used_percentage // empty')
if [ -n "$used_pct" ]; then
  ctx_str=$(printf "ctx:%.0f%%" "$used_pct")
else
  ctx_str="ctx:--"
fi

five_used=$(echo "$input" | jq -r '.rate_limits.five_hour.used_percentage // empty')
if [ -n "$five_used" ]; then
  five_remaining=$(echo "$five_used" | awk '{printf "%.0f", 100 - $1}')
  five_str="5h:${five_remaining}% left"
else
  five_str=""
fi

cwd=$(echo "$input" | jq -r '.workspace.current_dir // .cwd // empty')
if [ -n "$cwd" ]; then
  branch=$(git -C "$cwd" --no-optional-locks symbolic-ref --short HEAD 2>/dev/null)
fi
if [ -n "$branch" ]; then
  branch_str="$branch"
else
  branch_str=""
fi

parts="$model  $ctx_str"
[ -n "$five_str" ] && parts="$parts  $five_str"
[ -n "$branch_str" ] && parts="$parts  $branch_str"

printf "%s" "$parts"

# A vault note can be readable in this terminal while macOS restricts launchd.
if [[ -n "${CMUX_SURFACE_ID:-}" && "$HOME/.config/cmux/notes.md" -nt "$dashboard_cache_dir/notes-preview.json" ]]; then
  "$HOME/.local/bin/cmux-sidebar-dashboard" --notes-only </dev/null >/dev/null 2>&1 &
fi
