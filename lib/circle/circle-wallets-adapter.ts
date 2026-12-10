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

import { createCircleWalletsAdapter } from "@circle-fin/adapter-circle-wallets";
import { SUPPORTED_CHAINS, type SupportedChain } from "@/lib/chain-config";
import {
  circleCredentialErrorMessage,
  redactCircleSecrets,
} from "@/lib/circle/credentials";

type CircleWalletsAdapter = ReturnType<typeof createCircleWalletsAdapter>;

/** Mainnet chains this app gives the Circle Wallets adapter. No testnets. */
export const CIRCLE_WALLETS_CHAINS = [
  "Arc",
  "Ethereum",
  "Arbitrum",
  "Base",
] as const satisfies readonly SupportedChain[];

function assertAppChainList() {
  const configured = SUPPORTED_CHAINS.map((chain) => chain.value);
  const sameList =
    configured.length === CIRCLE_WALLETS_CHAINS.length &&
    CIRCLE_WALLETS_CHAINS.every((chain, index) => configured[index] === chain);
  if (!sameList) {
    throw new Error(
      `Supported chains must be ${CIRCLE_WALLETS_CHAINS.join(", ")} mainnet only`,
    );
  }
}

type AdvertisedChain = {
  type?: string;
  chain?: string;
  name?: string;
  isTestnet?: boolean;
};

let cachedAdapter: CircleWalletsAdapter | null = null;

function advertisedChains(adapter: CircleWalletsAdapter): AdvertisedChain[] {
  const supported = adapter.capabilities?.supportedChains;
  if (!supported) {
    throw new Error("Circle wallets adapter did not report supported chains");
  }
  return supported as unknown as AdvertisedChain[];
}

function restrictToAppChains(adapter: CircleWalletsAdapter) {
  assertAppChainList();
  const supported = advertisedChains(adapter);
  const ordered = CIRCLE_WALLETS_CHAINS.map((id) => {
    const match = supported.find(
      (chain) =>
        chain.type === "evm" &&
        chain.isTestnet === false &&
        chain.chain === id,
    );
    if (!match) {
      throw new Error(`Circle wallets adapter is missing ${id} mainnet`);
    }
    return match;
  });

  supported.splice(0, supported.length, ...ordered);
}

/**
 * Developer-controlled Circle Wallets adapter from the App Kit setup.
 * Missing or .env.example placeholder credentials throw the existing
 * credential error before `createCircleWalletsAdapter` runs.
 * Viem signs the private-key path in `createAppKitAdapter`. Circle's package
 * uses that viem adapter for EVM and loads its Solana adapter only if a
 * Solana chain is requested. This function never requests one.
 */
export function createCircleWalletsAppKitAdapter(): CircleWalletsAdapter {
  const credentialError = circleCredentialErrorMessage();
  if (credentialError) {
    throw new Error(credentialError);
  }

  const apiKey = process.env.CIRCLE_API_KEY?.trim() ?? "";
  const entitySecret = process.env.CIRCLE_ENTITY_SECRET?.trim() ?? "";

  try {
    const adapter = createCircleWalletsAdapter({ apiKey, entitySecret });
    restrictToAppChains(adapter);
    return adapter;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Circle wallets adapter setup failed";
    throw new Error(redactCircleSecrets(message));
  }
}

export function getCircleWalletsAppKitAdapter(): CircleWalletsAdapter {
  if (!cachedAdapter) {
    cachedAdapter = createCircleWalletsAppKitAdapter();
  }
  return cachedAdapter;
}

/**
 * Operation context from the Circle Wallets setup: adapter, chain, and address.
 * `chain` must be one of Arc, Ethereum, Arbitrum, or Base.
 */
export function circleWalletsOperationFrom(
  chain: SupportedChain,
  address: string,
) {
  const adapter = getCircleWalletsAppKitAdapter();
  const match = advertisedChains(adapter).find((item) => item.chain === chain);
  if (!match || match.type !== "evm" || match.isTestnet !== false) {
    throw new Error(
      `Circle wallets adapter supports ${CIRCLE_WALLETS_CHAINS.join(", ")} mainnet only`,
    );
  }

  return {
    adapter,
    chain: match.chain as SupportedChain,
    address,
  };
}
