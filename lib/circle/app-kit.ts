/**
 * Copyright 2026 Circle Internet Group, Inc.  All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { createSolanaAdapterFromPrivateKey } from "@circle-fin/adapter-solana";
import { createViemAdapterFromPrivateKey } from "@circle-fin/adapter-viem-v2";
import { AppKit } from "@circle-fin/app-kit";
import * as appKitChains from "@circle-fin/app-kit/chains";
import {
  Arc,
  ArcTestnet,
  Arbitrum,
  Ethereum,
  EthereumSepolia,
} from "@circle-fin/app-kit/chains";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";

type AppKitChainDefinition = {
  type: string;
  chain: string;
  name: string;
  title?: string;
  isTestnet: boolean;
  cctp?: unknown;
};

function isAppKitChain(value: unknown): value is AppKitChainDefinition {
  if (!value || typeof value !== "object") return false;
  const chain = value as Record<string, unknown>;
  return (
    typeof chain.type === "string" &&
    typeof chain.chain === "string" &&
    typeof chain.name === "string" &&
    typeof chain.isTestnet === "boolean"
  );
}

/** Every chain definition App Kit ships (EVM and Solana). */
export const APP_KIT_CHAINS: AppKitChainDefinition[] = Object.values(
  appKitChains
).filter(isAppKitChain);

export type AppKitChainSummary = {
  id: string;
  name: string;
  type: string;
  testnet: boolean;
  bridgeable: boolean;
};

export function listAppKitChains(): AppKitChainSummary[] {
  return APP_KIT_CHAINS.map((chain) => ({
    id: chain.chain,
    name: chain.name,
    type: chain.type,
    testnet: chain.isTestnet,
    bridgeable: chain.cctp != null,
  }));
}

export function resolveAppKitChain(
  input: string
): AppKitChainDefinition | undefined {
  const raw = input.trim().toLowerCase();
  const underscored = raw.replace(/[\s-]+/g, "_");
  return APP_KIT_CHAINS.find((chain) => {
    const labels = [chain.chain, chain.name, chain.title ?? ""].map((label) =>
      label.toLowerCase()
    );
    return (
      labels.includes(raw) ||
      labels.includes(underscored) ||
      chain.chain.toLowerCase() === underscored
    );
  });
}

// Viem chain.name can differ from App Kit chain.name (e.g. "Sepolia" vs "Ethereum Sepolia").
const DEFAULT_RPC_BY_CHAIN_ID: Record<number, string> = {
  [EthereumSepolia.chainId]: "https://ethereum-sepolia-rpc.publicnode.com",
  [ArcTestnet.chainId]: "https://rpc.testnet.arc.io",
  [Ethereum.chainId]: "https://ethereum-rpc.publicnode.com",
  [Arc.chainId]: "https://rpc.mainnet.arc.io",
  [Arbitrum.chainId]: "https://arb1.arbitrum.io/rpc",
};

function resolveRpcUrl(chain: { id?: number; name?: string }): string | undefined {
  const chainId = chain.id;
  const chainName = chain.name ?? "";

  const isSepolia =
    chainId === EthereumSepolia.chainId ||
    chainName === EthereumSepolia.name ||
    chainName === "Sepolia";
  if (isSepolia) {
    if (process.env.ETHEREUM_SEPOLIA_RPC_URL) {
      return process.env.ETHEREUM_SEPOLIA_RPC_URL;
    }
    return DEFAULT_RPC_BY_CHAIN_ID[EthereumSepolia.chainId];
  }

  const isArcTestnet =
    chainId === ArcTestnet.chainId ||
    chainName === ArcTestnet.name ||
    chainName === "Arc Testnet";
  if (isArcTestnet) {
    if (process.env.ARC_TESTNET_RPC_URL) {
      return process.env.ARC_TESTNET_RPC_URL;
    }
    return DEFAULT_RPC_BY_CHAIN_ID[ArcTestnet.chainId];
  }

  if (
    (chainId === Ethereum.chainId || chainName === Ethereum.name) &&
    process.env.ETH_RPC_URL
  ) {
    return process.env.ETH_RPC_URL;
  }

  if (
    (chainId === Arc.chainId || chainName === Arc.name) &&
    process.env.ARC_RPC_URL
  ) {
    return process.env.ARC_RPC_URL;
  }

  if (chainId != null && DEFAULT_RPC_BY_CHAIN_ID[chainId]) {
    return DEFAULT_RPC_BY_CHAIN_ID[chainId];
  }

  // Unlisted EVM chains use the adapter's built-in public RPC.
  return undefined;
}

function transportFor(chain: { id?: number; name?: string }) {
  return http(resolveRpcUrl(chain), {
    retryCount: 3,
    timeout: 30_000,
  });
}

function resolvePrivateKey(privateKey?: string): Hex {
  const raw =
    privateKey ?? process.env.PRIVATE_KEY ?? process.env.EVM_PRIVATE_KEY;
  if (!raw) {
    throw new Error(
      "Missing PRIVATE_KEY (or EVM_PRIVATE_KEY) environment variable"
    );
  }

  const key = raw.startsWith("0x") ? raw : `0x${raw}`;
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error(
      "PRIVATE_KEY must be a 32-byte hex string (with or without 0x prefix)"
    );
  }
  return key as Hex;
}

/**
 * One Viem adapter from a single EVM private key.
 * The adapter covers every EVM chain App Kit supports. Env RPC overrides
 * apply where set; every other chain uses the built-in public RPC.
 * Solana uses {@link createSolanaAppKitAdapter}.
 */
export function createAppKitAdapter(privateKey?: string) {
  const key = resolvePrivateKey(privateKey);

  return createViemAdapterFromPrivateKey({
    privateKey: key,
    getPublicClient: ({ chain }) =>
      createPublicClient({
        chain,
        transport: transportFor(chain),
      }),
    getWalletClient: ({ chain, account }) =>
      createWalletClient({
        account,
        chain,
        transport: transportFor(chain),
      }),
  });
}

/**
 * One Solana adapter from SOLANA_PRIVATE_KEY.
 * Covers Solana mainnet and Solana Devnet. The key may be base58, base64,
 * or a JSON byte array, which is what the Solana adapter accepts.
 */
export function createSolanaAppKitAdapter(privateKey?: string) {
  const key = privateKey ?? process.env.SOLANA_PRIVATE_KEY;
  if (!key) {
    throw new Error("Missing SOLANA_PRIVATE_KEY environment variable");
  }
  return createSolanaAdapterFromPrivateKey({ privateKey: key });
}

export function adapterForAppKitChain(
  chain: AppKitChainDefinition,
  privateKey?: string
) {
  if (chain.type === "solana") {
    return createSolanaAppKitAdapter(privateKey);
  }
  if (chain.type === "evm") {
    return createAppKitAdapter(privateKey);
  }
  throw new Error(
    `No private-key adapter for ${chain.name} (${chain.type})`
  );
}

let cachedKit: AppKit | null = null;

export function getAppKit(): AppKit {
  if (!cachedKit) {
    cachedKit = new AppKit();
  }
  return cachedKit;
}
