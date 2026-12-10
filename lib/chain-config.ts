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

export type MainnetChain = "Arc" | "Ethereum" | "Arbitrum";

export type SupportedChain =
  | MainnetChain
  | "arcTestnet"
  | "baseSepolia"
  | "avalancheFuji";

export const MAINNET_CHAIN_IDS = {
  arc: 5042,
  ethereum: 1,
  arbitrum: 42161,
} as const;

export const APP_KIT_CHAIN_IDS = {
  arc: "Arc",
  ethereum: "Ethereum",
  arbitrum: "Arbitrum",
} as const satisfies Record<keyof typeof MAINNET_CHAIN_IDS, MainnetChain>;

export const CHAIN_NAMES: Record<SupportedChain, string> = {
  Arc: "Arc",
  Ethereum: "Ethereum",
  Arbitrum: "Arbitrum",
  arcTestnet: "Arc Testnet",
  avalancheFuji: "Avalanche Fuji",
  baseSepolia: "Base Sepolia",
};

export const NATIVE_TOKENS: Record<SupportedChain, string> = {
  Arc: "USDC",
  Ethereum: "ETH",
  Arbitrum: "ETH",
  arcTestnet: "ARC",
  avalancheFuji: "AVAX",
  baseSepolia: "ETH",
};

export const SUPPORTED_CHAINS: Array<{ value: SupportedChain; label: string }> = [
  { value: "Arc", label: "Arc" },
  { value: "Ethereum", label: "Ethereum" },
  { value: "Arbitrum", label: "Arbitrum" },
  { value: "arcTestnet", label: "Arc Testnet" },
  { value: "baseSepolia", label: "Base Sepolia" },
  { value: "avalancheFuji", label: "Avalanche Fuji" },
];

export interface ChainBalance {
  chain: string;
  balance: number;
  address: string;
}
