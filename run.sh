#!/usr/bin/env bash
set -euo pipefail

# ── colours ────────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

info()    { echo -e "${CYAN}[info]${RESET}  $*"; }
ok()      { echo -e "${GREEN}[ok]${RESET}    $*"; }
warn()    { echo -e "${YELLOW}[warn]${RESET}  $*"; }
die()     { echo -e "${RED}[error]${RESET} $*" >&2; exit 1; }

echo -e "\n${BOLD}  Interview Assist — startup${RESET}\n"

# ── cleanup on exit ────────────────────────────────────────────────────────────
PIDS=()
cleanup() {
  echo -e "\n${YELLOW}Shutting down…${RESET}"
  for pid in "${PIDS[@]}"; do
    kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
  echo "Done."
}
trap cleanup EXIT INT TERM

# ── 1. check Node / npm ────────────────────────────────────────────────────────
command -v node >/dev/null 2>&1 || die "Node.js not found. Install from https://nodejs.org"
command -v npm  >/dev/null 2>&1 || die "npm not found."
ok "Node $(node --version)"

# ── 2. install node deps if needed ────────────────────────────────────────────
if [[ ! -d node_modules ]]; then
  info "node_modules missing — running npm install…"
  npm install
fi
ok "node_modules present"

# ── 3. check Ollama ────────────────────────────────────────────────────────────
command -v ollama >/dev/null 2>&1 || die "Ollama not found. Install from https://ollama.com"

if ! curl -sf http://localhost:11434 >/dev/null 2>&1; then
  info "Starting Ollama server…"
  ollama serve &>/tmp/ollama.log &
  PIDS+=($!)
  # wait until ready
  for i in {1..15}; do
    curl -sf http://localhost:11434 >/dev/null 2>&1 && break
    sleep 1
  done
  curl -sf http://localhost:11434 >/dev/null 2>&1 || die "Ollama failed to start. Check /tmp/ollama.log"
  ok "Ollama started"
else
  ok "Ollama already running"
fi

# ── 4. pull required Ollama models if absent ───────────────────────────────────
CHAT_MODEL="${CHAT_MODEL:-qwen3:8b}"
EMBED_MODEL="${EMBED_MODEL:-nomic-embed-text}"

for model in "$CHAT_MODEL" "$EMBED_MODEL"; do
  if ollama list 2>/dev/null | grep -q "^${model}"; then
    ok "Model ${model} present"
  else
    info "Pulling ${model} (this may take a while)…"
    ollama pull "$model" || die "Failed to pull ${model}"
    ok "Model ${model} ready"
  fi
done

# ── 5. check Python / ChromaDB ─────────────────────────────────────────────────
command -v python3 >/dev/null 2>&1 || die "python3 not found — needed for ChromaDB."

if ! python3 -c "import chromadb" 2>/dev/null; then
  info "chromadb Python package not found — installing…"
  pip3 install chromadb --quiet || die "pip3 install chromadb failed."
fi
ok "chromadb Python package present"

# ── 6. start ChromaDB ─────────────────────────────────────────────────────────
CHROMA_PORT=8000
if curl -sf "http://localhost:${CHROMA_PORT}/api/v2/heartbeat" >/dev/null 2>&1; then
  ok "ChromaDB already running on :${CHROMA_PORT}"
else
  mkdir -p ./chroma-data
  info "Starting ChromaDB on :${CHROMA_PORT}…"
  chroma run --path ./chroma-data --port "$CHROMA_PORT" &>/tmp/chroma.log &
  PIDS+=($!)
  for i in {1..15}; do
    curl -sf "http://localhost:${CHROMA_PORT}/api/v2/heartbeat" >/dev/null 2>&1 && break
    sleep 1
  done
  curl -sf "http://localhost:${CHROMA_PORT}/api/v2/heartbeat" >/dev/null 2>&1 \
    || die "ChromaDB failed to start. Check /tmp/chroma.log"
  ok "ChromaDB started on :${CHROMA_PORT}"
fi

# ── 7. start Next.js ───────────────────────────────────────────────────────────
info "Starting Next.js dev server on :3000…"
npm run dev &
PIDS+=($!)

echo -e "\n${GREEN}${BOLD}All services running.${RESET}"
echo -e "  App        → ${CYAN}http://localhost:3000${RESET}"
echo -e "  ChromaDB   → ${CYAN}http://localhost:${CHROMA_PORT}${RESET}"
echo -e "  Ollama     → ${CYAN}http://localhost:11434${RESET}"
echo -e "\nPress ${BOLD}Ctrl+C${RESET} to stop everything.\n"

# keep script alive so trap fires on Ctrl+C
wait
