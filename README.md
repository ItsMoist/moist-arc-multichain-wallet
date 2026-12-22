# Arc Multichain Wallet

A sample application demonstrating how to build optimal USDC interoperability UX for wallets using Arc and Circle Gateway. This app showcases unified balance management, deposits, and cross-chain transfers across multiple EVM chains using Next.js and Supabase.

<img width="830" height="658" alt="Interface for depositing to and transfering from a Gateway balance" src="public/screenshot.png" />

## Table of Contents

- [Features](#features)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [How It Works](#how-it-works)
- [Environment Variables](#environment-variables)
- [Security & Usage Model](#security--usage-model)
- [Getting Testnet USDC](#getting-testnet-usdc)
- [Resources](#resources)

## Features

- **Sign up / sign in** (`app/auth/`) — Supabase-authenticated accounts. New accounts must use an `@moistly.xyz` email, and the signup page is served on `moistly.xyz` (local hosts stay available for development).
- **Dashboard** (`/dashboard`) — unified, cross-chain USDC balance backed by Circle Gateway.
- **Deposit** — transfer USDC to the Gateway Wallet to make it available across every supported chain.
- **Cross-chain transfer** — sign a burn intent, get it attested by the Gateway API, and mint USDC on the destination chain.
- **Transaction history** (`/dashboard/history`) — deposits and transfers for the signed-in user.

## Prerequisites

- Node.js 20.x or newer
- npm (automatically installed when Node.js is installed)
- Docker (for running Supabase locally)
- Circle Developer Controlled Wallets [API key](https://console.circle.com/signin) and [Entity Secret](https://developers.circle.com/wallets/dev-controlled/register-entity-secret)

## Serve on your own machine

This app can run on your machine behind a domain and TLS. Next.js stays on `127.0.0.1:3000`. Caddy terminates HTTPS in front of it.

1. Point your app domain, and a Supabase hostname if you run local Supabase, at this machine.
2. Copy `.env.example` to `.env.local`. Set `APP_URL=https://your-domain` and `NEXT_PUBLIC_SUPABASE_URL=https://supabase.your-domain`.
3. Start Supabase, then serve:

   ```bash
   npx supabase start
   DOMAIN=your-domain SUPABASE_DOMAIN=supabase.your-domain ./scripts/serve-self-host.sh
   ```

An HTTPS page cannot call the local HTTP Supabase port, so Caddy also terminates TLS for Supabase. If you use hosted Supabase, set `NEXT_PUBLIC_SUPABASE_URL` to that HTTPS project URL and leave the Supabase proxy unused.

For a local TLS check without a public domain:

```bash
DOMAIN=localhost SUPABASE_DOMAIN=supabase.localhost ./scripts/serve-self-host.sh
```

Circle API keys and the entity secret stay in server environment variables. The clone wallet private key is encrypted in the browser with the wallet passphrase and is never written to the database.

Sign up is limited to `@moistly.xyz`. Supabase Auth enforces that with the `before_user_created` hook in `supabase/config.toml`, so a direct Auth API call cannot create an account on another email domain. Apply migrations with `npx supabase db reset` on a fresh local database, or `npx supabase migration up` on an existing one, then restart Supabase so Auth loads the hook. Existing accounts can still sign in.

## Getting Started

1. Clone the repository and install dependencies:

   ```bash
   git clone git@github.com:akelani-circle/arc-multichain-wallet.git
   cd arc-multichain-wallet
   npm install
   ```
   
2. Set up environment variables:

   ```bash
   cp .env.example .env.local
   ```

   Then edit `.env.local` and fill in all required values (see [Environment Variables](#environment-variables) below).

3. Set up Supabase (Local)
   This project uses **local Supabase** via Docker for development:

   ```bash
   # Start local Supabase (requires Docker)
   npx supabase start

   # Push database migrations
   npx supabase db push
   ```
   **Note:** If you prefer cloud-hosted Supabase, you can use:
   
   ```bash
   npx supabase link
   npx supabase db push
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

   The app will be available at `http://localhost:3000`.

## How It Works

- Built with [Next.js](https://nextjs.org/) and [Supabase](https://supabase.com/)
- Uses [Circle Gateway](https://developers.circle.com/gateway) for unified USDC balance and cross-chain transfers
- Integrates [Circle Developer Controlled Wallets](https://developers.circle.com/wallets/dev-controlled) for server-side wallet operations
- Demonstrates wallet connectivity with [Wagmi](https://wagmi.sh/) and [Viem](https://viem.sh/)

### Unified Balance

When you deposit USDC to the Gateway Wallet, it becomes part of your unified balance accessible from any supported chain. The Gateway Wallet uses the same address on all chains: `0x0077777d7EBA4688BDeF3E311b846F25870A19B9`

### Deposit Flow

1. Approve Gateway Wallet to spend your USDC
2. Call `deposit()` to transfer USDC to Gateway
3. Balance becomes available across all chains after finalization

### Cross-Chain Transfer Flow

1. Create and sign burn intent (EIP-712)
2. Submit to Gateway API for attestation
3. Call `gatewayMint()` on destination chain
4. USDC minted on destination

## Environment Variables

Copy `.env.example` to `.env.local` and fill in the required values:

```bash
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-or-anon-key

# Circle
CIRCLE_API_KEY=your-circle-api-key
CIRCLE_ENTITY_SECRET=your-circle-entity-secret
```

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase URL the browser calls. Use HTTPS when the app is served over HTTPS. |
| `SUPABASE_URL` | Server-side | Optional loopback Supabase URL for server requests. Falls back to `NEXT_PUBLIC_SUPABASE_URL`. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase publishable (anon) key. |
| `CIRCLE_API_KEY` | Server-side, secret | Circle API key for Gateway and wallet operations. |
| `CIRCLE_ENTITY_SECRET` | Server-side, secret | Circle entity secret for signing wallet operations. |
| `APP_URL` | Public | Canonical app URL. Set this to `https://your-domain` when serving behind TLS. |

## Scripts

- `npm run dev`: Start Next.js development server with auto-reload
- `npx supabase start`: Start local Supabase instance

## Security & Usage Model

This sample application:
- Assumes testnet usage only — never use mainnet private keys with this application
- Handles Circle secrets via server environment variables
- Encrypts the clone wallet private key in the browser with a wallet passphrase
- Keeps server wallet routes behind a signed-in session
- Is not intended for production use without modification

See `SECURITY.md` for vulnerability reporting guidelines. Please report issues privately via Circle's bug bounty program.

## Getting Testnet USDC

To test the application, you'll need testnet USDC on the supported chains. Use the Circle Faucet to get free testnet tokens:

### Using the Circle Faucet

1. **Get Your Wallet Address**: After signing up, your Circle Wallet addresses will be displayed in the dashboard
2. **Visit the Faucet**: Go to [https://faucet.circle.com/](https://faucet.circle.com/)
3. **Request Tokens**: 
   - Enter your wallet address
   - Select the desired testnet (Arc Testnet, Base Sepolia, or Avalanche Fuji)
   - Request USDC
4. **Wait for Confirmation**: Transactions typically confirm within a few minutes
5. **Deposit to Gateway**: Once received, use the "Deposit" tab to add USDC to your Gateway balance

### Supported Testnets

- **Arc Testnet**: Primary chain for deposits and Gateway operations
- **Base Sepolia**: Ethereum Layer 2 testnet
- **Avalanche Fuji**: Avalanche testnet

### Note on Gas Fees

When transferring USDC cross-chain, you'll need native tokens on the destination chain to pay for gas fees:
- **Arc Testnet**: USDC (no additional gas token needed)
- **Base Sepolia**: ETH (get from [Base Sepolia Faucet](https://www.alchemy.com/faucets/base-sepolia))
- **Avalanche Fuji**: AVAX (get from [Avalanche Faucet](https://core.app/tools/testnet-faucet/))

## Resources

- [Circle Gateway Documentation](https://developers.circle.com/gateway)
- [Unified Balance Guide](https://developers.circle.com/gateway/howtos/create-unified-usdc-balance)
- [Circle Faucet](https://faucet.circle.com/)
