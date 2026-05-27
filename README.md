# VeriRelay

VeriRelay is a verifiable autonomous stablecoin relay. It accepts USDT on TRON on behalf of developers, assigns deterministic deposit addresses, detects customer payments, deducts a relay fee, and forwards the net payout to the developer. Around that core payment flow, it operates a small treasury system: TRX is kept available for gas sponsorship, idle stablecoin capital can be moved into Aave, and agent reasoning can be funded through x402 micropayments on Base.

The long-term product direction is a payment machine that can prove what happened before it automates more: every deposit, fee, payout, bridge, treasury action, and agent decision should become auditable state. The agent is useful because it can review metrics and propose or execute operational decisions, but the system should remain deterministic, ledger-backed, and safe even when the agent is unavailable.

---

## Product Thesis

Stablecoin payment processors normally rely on centralized custody, manual operations, opaque fee decisions, and card-funded infrastructure. VeriRelay explores a different shape:

1. **Developer-first USDT acceptance** — developers register, receive an API key, and create payment sessions for TRON USDT checkout.
2. **Gas-aware settlement** — customers can pay in USDT while the relay manages TRX/energy requirements for forwarding.
3. **Auditable autonomous operations** — an agent can review revenue, costs, failed payments, confirmation times, treasury balances, and experiments before making bounded changes.
4. **Self-funded reasoning** — x402 fees can fund inference, making agent operation part of the business model rather than an external subscription.
5. **Treasury-aware capital allocation** — idle balances can be bridged or supplied to Aave when policy allows it, while liquid float remains available for payouts.

The immediate goal is not maximum autonomy. The immediate goal is to make the relay verifiable enough that autonomy becomes safe.

---

## Current Capabilities

- Fastify API for developer registration, payment creation, payment status, admin operations, and internal agent tools.
- SQLite persistence for developers, payments, address pool entries, confirmations, metrics, settings, logs, and experiments.
- Immutable ledger events for payment creation, detection, confirmation, forwarding, expiration, bridge transitions, and x402 verification.
- HD-derived TRON deposit address pool from a single BIP-39 seed phrase.
- TRON monitor that polls active deposit addresses, detects USDT, tracks confirmations, sponsors energy, and forwards payouts.
- Optional Base payout path through cross-chain bridging.
- Aave v3 execution layer for Arbitrum stablecoin lending.
- x402-gated payment creation path for request-level API fees.
- OpenClaw bridge process for board-meeting and anomaly-response agent sessions.
- Admin/debug endpoints for balance snapshots, logs, anomaly checks, and manual tool execution.
- Akash deployment manifest for decentralized hosting experiments.

---

## Safety Roadmap

This repo is a serious prototype, not production-ready custody software. The next phase is to turn it into a verifiable payment machine.

Priority work:

1. **Ledger-first accounting** — extend immutable ledger rows to sponsorship costs, Aave actions, agent tool calls, webhook delivery, and retry attempts.
2. **Strict money math everywhere** — continue replacing floating point amount handling with bigint/decimal-safe helpers.
3. **x402 settlement verification** — make API-fee settlement explicit, testable, and recorded before paid endpoints proceed.
4. **Payment state hardening** — track outbound tx hashes separately from inbound tx hashes and bridge order IDs.
5. **Agent guardrails** — add dry-run mode, hard spend limits, policy checks, and optional human approval for capital-moving actions.
6. **Operational security** — hash API keys, strengthen admin/internal auth, add webhook delivery persistence, and define key-management boundaries.
7. **End-to-end tests** — cover registration, idempotent payment creation, address reuse, expiration, webhook signing, ledger events, and monitor state transitions.

---

## Architecture

Three processes run in a single Docker container managed by `supervisord`:

| Process | Port | Role |
|---------|------|------|
| **Relay** (Node.js) | 3000 (public) | HTTP API, payment monitor, wallet ops, SQLite |
| **ClawRouter** (Node.js) | 8402 (internal) | x402-native OpenAI-compatible inference router |
| **OpenClaw Bridge** (Python) | 4001 (internal) | Runs agent sessions, executes tool decisions |

All inter-process communication uses localhost. The relay exposes port 3000 externally; the other two are internal only.

### Payment Flow

```text
Developer calls POST /payment/create
  -> relay returns a TRON deposit address from the HD pool
  -> monitor polls TRON for incoming USDT
  -> sufficient balance detected
  -> relay sponsors energy when needed
  -> relay waits for confirmations
  -> relay forwards net amount to developer
  -> webhook is signed and delivered
  -> metrics and logs are recorded
```

### Agent Loop

```text
Daily cron or anomaly event
  -> relay calls POST bridge:4001/agent/run
  -> bridge reads AGENTS.md + SOUL.md + MEMORY.md
  -> inference is requested through ClawRouter
  -> agent calls /internal/* tools for bounded actions
  -> memory and logs are updated
```

The relay payment path does not require the agent to be online.

---

## Wallet Structure

All wallets are derived from a single BIP-39 seed phrase (`WDK_SEED_PHRASE`):

| Index | Chain | Derivation path | Role |
|-------|-------|-----------------|------|
| 0 | TRON | `m/44'/195'/0'/0/0` | Relay hot wallet, TRX reserve, energy sponsorship |
| 1-2 | TRON | `m/44'/195'/0'/0/1-2` | Reserved |
| 3+ | TRON | `m/44'/195'/0'/0/3+` | Customer deposit addresses |
| 0 | EVM | `m/44'/60'/0'/0/0` | Base USDC, Arbitrum USDT/USDC/ETH, Aave |

---

## Running Locally

Requirements: Node.js 22+ or 24+, Python 3.11+, Docker for production-style runs.

```bash
npm install
pip install -r openclaw-bridge/requirements.txt

cp .env.example .env
# Edit .env: WDK_SEED_PHRASE, TRON_API_KEY, RPC URLs, CDP keys, ADMIN_API_KEY, etc.

npm run dev
```

The relay starts on port 3000. The OpenClaw bridge and ClawRouter are started by the Docker/supervisord flow.

Production build:

```bash
npm run build
npm start
```

---

## Docker

```bash
docker build -t verirelay .

docker run --env-file .env -p 3000:3000 verirelay
```

Mount a persistent volume at `/app/data` to preserve the SQLite database and agent memory across restarts:

```bash
docker run --env-file .env -p 3000:3000 \
  -v verirelay-data:/app/data verirelay
```

---

## Deploying To Akash

See `akash/deploy.yaml`. Before deploying from a new GitHub repo, update the image reference:

```yaml
image: ghcr.io/YOUR_GITHUB_USERNAME/verirelay:latest
```

Then build and publish your new container image from your new repository.

---

## API

All endpoints are on port 3000.

### Developer Endpoints

```text
POST /developer/register     Register and receive an API key
GET  /developer/me           Verify your API key
```

Register:

```json
{
  "receivingAddress": "TYour...TronAddress",
  "webhookUrl": "https://yourapp.com/webhook",
  "webhookSecret": "your-32-char-secret",
  "payoutChain": "tron"
}
```

### Payment Endpoints

```text
POST /payment/create         Create a payment session
GET  /payment/:id/status     Poll payment status
```

Create payment:

```json
{
  "amount": "10.00",
  "currency": "USDT",
  "orderId": "order-123",
  "expiresInMinutes": 30
}
```

Response includes a TRON deposit address, exact `amountDue`, net amount, expiration time, and payment ID. Reusing the same `orderId` for the same developer returns the existing payment session instead of allocating another address.

### Admin Endpoints

Admin routes require `X-Admin-Key` when `ADMIN_API_KEY` is set.

```text
GET  /admin/status
GET  /admin/logs
GET  /admin/ledger
GET  /admin/memory
POST /admin/board-meeting
POST /admin/anomaly-check
POST /admin/trigger-tool
POST /admin/trigger-anomaly/:type
```

Ledger queries support `refType`, `refId`, `eventType`, `since`, and `limit` query params. For example:

```text
GET /admin/ledger?refType=payment&refId=<payment-id>
GET /admin/ledger?eventType=payment.forwarded&limit=20
```

---

## Configuration

Key environment variables:

| Variable | Description |
|----------|-------------|
| `WDK_SEED_PHRASE` | BIP-39 seed phrase used for all derived wallets |
| `TRON_RPC_URL` | TronGrid endpoint |
| `TRON_API_KEY` | TronGrid API key |
| `TRON_USDT_CONTRACT` | USDT TRC-20 contract |
| `BASE_RPC_URL` | Base RPC endpoint |
| `ARBITRUM_RPC_URL` | Arbitrum RPC endpoint |
| `CDP_API_KEY_NAME` / `CDP_API_KEY_PRIVATE_KEY` | Coinbase CDP credentials for x402 integration |
| `ADMIN_API_KEY` | Protects `/admin/*` routes |
| `RELAY_FEE_PERCENT` | Starting relay fee before agent updates |
| `AAVE_MIN_FLOAT_DAYS` | Days of average volume to keep liquid |
| `BOARD_MEETING_CRON` | Daily agent board-meeting schedule |

---

## Funding Requirements

For mainnet operation, fund the derived wallets:

| Wallet | Minimum | Purpose |
|--------|---------|---------|
| TRON index 0 | 100+ TRX | Energy sponsorship and account activation |
| EVM index 0 on Base | $5+ USDC | x402/inference funding and Base operations |
| EVM index 0 on Arbitrum | 0.005+ ETH | Aave and bridge gas |

Use testnets and small amounts until ledger accounting, x402 settlement recording, and agent guardrails are fully implemented.
