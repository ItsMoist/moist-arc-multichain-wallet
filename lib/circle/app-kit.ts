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

import { createViemAdapterFromPrivateKey } from "@circle-fin/adapter-viem-v2";
import { AppKit } from "@circle-fin/app-kit";
import * as appKitChains from "@circle-fin/app-kit/chains";
import { Arc, Arbitrum, Ethereum } from "@circle-fin/app-kit/chains";
import { createPublicClient, createWalletClient, http, type Hex } from "viem";

type ViemAdapterCapabilities = NonNullable<
  Parameters<typeof createViemAdapterFromPrivateKey>[0]["capabilities"]
>;

export type MainnetEvmChain = {
  type: "evm";
  chain: string;
  name: string;
  title?: string;
  isTestnet: false;
  chainId: number;
  cctp?: unknown;
};

function isMainnetEvmChain(value: unknown): value is MainnetEvmChain {
  if (!value || typeof value !== "object") return false;
  const chain = value as Record<string, unknown>;
  return (
    chain.type === "evm" &&
    chain.isTestnet === false &&
    typeof chain.chain === "string" &&
    typeof chain.name === "string" &&
    typeof chain.chainId === "number"
  );
}

/**
 * App Kit EVM chains with `isTestnet: false` only.
 * Arc, Ethereum, and Arbitrum are required. No testnet is included.
 */
export const supportedChains: MainnetEvmChain[] = Object.values(
  appKitChains as Record<string, unknown>
).filter(isMainnetEvmChain);

export const MAINNET_EVM_CHAINS = supportedChains;

/** Chains the CCTP bridge accepts. */
export const BRIDGE_CHAIN_IDS = ["Arc", "Ethereum", "Arbitrum"] as const;

export type BridgeChainId = (typeof BRIDGE_CHAIN_IDS)[number];

const REQUIRED_MAINNET_CHAINS: readonly BridgeChainId[] = BRIDGE_CHAIN_IDS;

function assertMainnetEvmChains(chains: readonly MainnetEvmChain[]) {
  const rejected = chains.find(
    (chain) => chain.type !== "evm" || chain.isTestnet
  );
  if (rejected) {
    throw new Error(
      `Refusing non-mainnet chain on the Viem adapter: ${rejected.chain}`
    );
  }

  for (const id of REQUIRED_MAINNET_CHAINS) {
    if (!chains.some((chain) => chain.chain === id)) {
      throw new Error(`Mainnet Viem adapter is missing ${id}`);
    }
  }
}

function envOverride(name: "ETH_RPC_URL" | "ARC_RPC_URL"): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

const PUBLIC_MAINNET_RPC = {
  ethereum: "https://ethereum-rpc.publicnode.com",
  arbitrum: "https://arb1.arbitrum.io/rpc",
  arc: "https://rpc.mainnet.arc.io",
} as const;

/** Alchemy's current mainnet hosts. Never a testnet host. */
const ALCHEMY_MAINNET_HOST = {
  ethereum: "eth-mainnet.g.alchemy.com",
  arbitrum: "arb-mainnet.g.alchemy.com",
  arc: "arc-mainnet.g.alchemy.com",
} as const;

function alchemyRpc(
  host: (typeof ALCHEMY_MAINNET_HOST)[keyof typeof ALCHEMY_MAINNET_HOST]
): string | undefined {
  const key = process.env.ALCHEMY_KEY?.trim();
  if (!key) return undefined;
  return `https://${host}/v2/${key}`;
}

function resolveRpcUrl(chain: { id?: number; name?: string }): string | undefined {
  const chainId = chain.id;
  const chainName = chain.name ?? "";

  if (chainId === Ethereum.chainId || chainName === Ethereum.name) {
    return (
      envOverride("ETH_RPC_URL") ??
      alchemyRpc(ALCHEMY_MAINNET_HOST.ethereum) ??
      PUBLIC_MAINNET_RPC.ethereum
    );
  }

  if (chainId === Arc.chainId || chainName === Arc.name) {
    return (
      envOverride("ARC_RPC_URL") ??
      alchemyRpc(ALCHEMY_MAINNET_HOST.arc) ??
      PUBLIC_MAINNET_RPC.arc
    );
  }

  if (
    chainId === Arbitrum.chainId ||
    chainName === Arbitrum.name ||
    chainName === "Arbitrum One"
  ) {
    return (
      alchemyRpc(ALCHEMY_MAINNET_HOST.arbitrum) ?? PUBLIC_MAINNET_RPC.arbitrum
    );
  }

  // Other mainnet EVM chains use the adapter's built-in public RPC.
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

function matchesChainLabel(chain: MainnetEvmChain, input: string): boolean {
  const raw = input.trim().toLowerCase();
  const underscored = raw.replace(/[\s-]+/g, "_");
  const labels = [chain.chain, chain.name, chain.title ?? ""].map((label) =>
    label.toLowerCase()
  );
  return (
    labels.includes(raw) ||
    labels.includes(underscored) ||
    chain.chain.toLowerCase() === underscored
  );
}

export function resolveMainnetEvmChain(
  input: string
): MainnetEvmChain | undefined {
  return MAINNET_EVM_CHAINS.find((chain) => matchesChainLabel(chain, input));
}

export function resolveBridgeChain(
  input: string
): MainnetEvmChain | undefined {
  const chain = resolveMainnetEvmChain(input);
  if (!chain || !BRIDGE_CHAIN_IDS.includes(chain.chain as BridgeChainId)) {
    return undefined;
  }
  return chain;
}

export type MainnetChainSummary = {
  id: string;
  name: string;
  type: "evm";
  testnet: false;
  bridgeable: boolean;
};

export function listMainnetEvmChains(): MainnetChainSummary[] {
  return MAINNET_EVM_CHAINS.map((chain) => ({
    id: chain.chain,
    name: chain.name,
    type: "evm" as const,
    testnet: false as const,
    bridgeable: chain.cctp != null,
  })).sort((a, b) => a.id.localeCompare(b.id));
}

export function listBridgeChains(): MainnetChainSummary[] {
  const byId = new Map(listMainnetEvmChains().map((chain) => [chain.id, chain]));
  return BRIDGE_CHAIN_IDS.flatMap((id) => {
    const chain = byId.get(id);
    return chain?.bridgeable ? [chain] : [];
  });
}

/**
 * One Viem adapter from a single EVM private key.
 * `supportedChains` is every App Kit chain with type `evm` and
 * `isTestnet: false`, including Arc, Ethereum, and Arbitrum.
 * When ALCHEMY_KEY is set, Ethereum, Arbitrum, and Arc use Alchemy mainnet.
 * ETH_RPC_URL and ARC_RPC_URL override Alchemy. An empty key is never sent.
 * Every other mainnet EVM chain uses the built-in public RPC.
 */
export function createAppKitAdapter(privateKey?: string) {
  assertMainnetEvmChains(supportedChains);
  const key = resolvePrivateKey(privateKey);

  return createViemAdapterFromPrivateKey({
    privateKey: key,
    capabilities: {
      supportedChains:
        supportedChains as ViemAdapterCapabilities["supportedChains"],
    },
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

let cachedKit: AppKit | null = null;

export function getAppKit(): AppKit {
  if (!cachedKit) {
    cachedKit = new AppKit();
  }
  return cachedKit;
}
