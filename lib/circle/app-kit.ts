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
import { Arc, Arbitrum, Base, Ethereum } from "@circle-fin/app-kit/chains";
import { privateKeyToAccount } from "viem/accounts";
import { createPublicClient, createWalletClient, http, type Address, type Hex } from "viem";

type AppKitViemAdapter = ReturnType<typeof createViemAdapterFromPrivateKey>;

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

/** Chains the local send and bridge flows accept. */
export const LOCAL_APP_CHAINS = ["Arc", "Ethereum", "Arbitrum", "Base"] as const;

export type LocalAppChainId = (typeof LOCAL_APP_CHAINS)[number];

const ADAPTER_CHAIN_DEFS = [Arc, Ethereum, Arbitrum, Base] as const;

/** Arc, Ethereum, Arbitrum, and Base mainnet only. */
export const MAINNET_EVM_CHAINS: MainnetEvmChain[] = ADAPTER_CHAIN_DEFS.filter(
  (chain) =>
    isMainnetEvmChain(chain) &&
    (LOCAL_APP_CHAINS as readonly string[]).includes(chain.chain)
);

function assertMainnetEvmChains(chains: readonly MainnetEvmChain[]) {
  const allowed = new Set<string>(LOCAL_APP_CHAINS);
  const rejected = chains.find(
    (chain) =>
      chain.type !== "evm" || chain.isTestnet || !allowed.has(chain.chain)
  );
  if (rejected) {
    throw new Error(`Refusing chain on the Viem adapter: ${rejected.chain}`);
  }

  if (chains.length !== LOCAL_APP_CHAINS.length) {
    throw new Error(
      "Viem adapter must list Arc, Ethereum, Arbitrum, and Base mainnet only"
    );
  }

  for (const id of LOCAL_APP_CHAINS) {
    if (!chains.some((chain) => chain.chain === id)) {
      throw new Error(`Mainnet Viem adapter is missing ${id}`);
    }
  }
}

function envOverride(
  name: "ETH_RPC_URL" | "ARC_RPC_URL" | "BASE_RPC_URL"
): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/** Alchemy host for a chain. An empty key must not be interpolated into a URL. */
function alchemyRpc(
  host: "eth-mainnet" | "arb-mainnet" | "arc-mainnet" | "base-mainnet"
): string | undefined {
  const key = process.env.ALCHEMY_KEY?.trim();
  if (!key) return undefined;
  return `https://${host}.g.alchemy.com/v2/${key}`;
}

function resolveRpcUrl(chain: { id?: number; name?: string }): string {
  const chainId = chain.id;
  const chainName = chain.name ?? "";

  if (chainId === Ethereum.chainId || chainName === Ethereum.name) {
    return (
      envOverride("ETH_RPC_URL") ??
      alchemyRpc("eth-mainnet") ??
      "https://ethereum-rpc.publicnode.com"
    );
  }

  if (chainId === Arc.chainId || chainName === Arc.name) {
    return (
      envOverride("ARC_RPC_URL") ??
      alchemyRpc("arc-mainnet") ??
      "https://rpc.mainnet.arc.io"
    );
  }

  if (
    chainId === Arbitrum.chainId ||
    chainName === Arbitrum.name ||
    chainName === "Arbitrum One"
  ) {
    return alchemyRpc("arb-mainnet") ?? "https://arb1.arbitrum.io/rpc";
  }

  if (chainId === Base.chainId || chainName === Base.name) {
    return (
      envOverride("BASE_RPC_URL") ??
      alchemyRpc("base-mainnet") ??
      "https://mainnet.base.org"
    );
  }

  throw new Error(
    `No RPC configured for ${chainName || chainId || "unknown chain"}. Adapter supports Arc, Ethereum, Arbitrum, and Base mainnet only.`
  );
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

/** Address of the server private-key signer. Does not return the key. */
export function getLocalSignerAddress(privateKey?: string): Address {
  return privateKeyToAccount(resolvePrivateKey(privateKey)).address;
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

export function resolveLocalAppChain(
  input: string
): MainnetEvmChain | undefined {
  const chain = resolveMainnetEvmChain(input);
  if (!chain) return undefined;
  if (!LOCAL_APP_CHAINS.includes(chain.chain as LocalAppChainId)) {
    return undefined;
  }
  return chain;
}

/**
 * One Viem adapter from a single EVM private key.
 * `capabilities.supportedChains` is Arc, Ethereum, Arbitrum, and Base mainnet.
 * ETH_RPC_URL, ARC_RPC_URL, and BASE_RPC_URL override Ethereum, Arc, and Base
 * when set. When ALCHEMY_KEY is set it is the default RPC host for those
 * chains. An empty key is not interpolated. Public RPC fallbacks exist only
 * for them.
 */
export function createAppKitAdapter(privateKey?: string): AppKitViemAdapter {
  assertMainnetEvmChains(MAINNET_EVM_CHAINS);
  const key = resolvePrivateKey(privateKey);

  return createViemAdapterFromPrivateKey({
    privateKey: key,
    capabilities: {
      addressContext: "user-controlled",
      supportedChains: MAINNET_EVM_CHAINS as never,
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
  }) as AppKitViemAdapter;
}

let cachedKit: AppKit | null = null;

export function getAppKit(): AppKit {
  if (!cachedKit) {
    cachedKit = new AppKit();
  }
  return cachedKit;
}
