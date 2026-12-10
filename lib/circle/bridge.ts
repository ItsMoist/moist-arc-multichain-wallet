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

import { AppKit, isRetryableError } from "@circle-fin/app-kit";
import {
  adapterForAppKitChain,
  getAppKit,
  resolveAppKitChain,
} from "@/lib/circle/app-kit";

type BridgeChain = Parameters<AppKit["bridge"]>[0]["from"]["chain"];

export type BridgeDirection = "sepolia-to-arc" | "arc-to-sepolia";

const LEGACY_DIRECTIONS: Record<BridgeDirection, { from: string; to: string }> =
  {
    "sepolia-to-arc": { from: "Ethereum_Sepolia", to: "Arc_Testnet" },
    "arc-to-sepolia": { from: "Arc_Testnet", to: "Ethereum_Sepolia" },
  };

export type BridgeStepSummary = {
  name: string;
  state: string;
  txHash?: string;
  explorerUrl?: string;
  errorMessage?: string;
};

export type BridgeSuccess = {
  success: true;
  state: string;
  amount: string;
  token: string;
  direction?: BridgeDirection;
  source: { chain: string; address: string };
  destination: { chain: string; address: string };
  steps: BridgeStepSummary[];
};

export type BridgeFailure = {
  success: false;
  error: string;
  state?: string;
  steps?: BridgeStepSummary[];
};

function summarizeSteps(
  steps: Array<{
    name: string;
    state: string;
    txHash?: string;
    explorerUrl?: string;
    errorMessage?: string;
  }>
): BridgeStepSummary[] {
  return steps.map((step) => ({
    name: step.name,
    state: step.state,
    txHash: step.txHash,
    explorerUrl: step.explorerUrl,
    errorMessage: step.errorMessage,
  }));
}

function extractErrorMessage(result: {
  steps: Array<{ errorMessage?: string; error?: unknown }>;
}): string {
  const failed = result.steps.find((step) => step.errorMessage || step.error);
  if (failed?.errorMessage) {
    return failed.errorMessage;
  }
  if (failed?.error instanceof Error) {
    return failed.error.message;
  }
  if (typeof failed?.error === "string") {
    return failed.error;
  }
  return "Bridge failed";
}

export async function bridgeUsdc(params: {
  amount: string;
  direction?: BridgeDirection;
  from?: string;
  to?: string;
}): Promise<BridgeSuccess | BridgeFailure> {
  const amount = params.amount.trim();
  const parsed = Number(amount);
  if (!amount || Number.isNaN(parsed) || parsed <= 0) {
    return { success: false, error: "Amount must be a positive number" };
  }

  const legacy = params.direction ? LEGACY_DIRECTIONS[params.direction] : undefined;
  const fromId = params.from ?? legacy?.from;
  const toId = params.to ?? legacy?.to;
  if (!fromId || !toId) {
    return { success: false, error: "Missing source or destination chain" };
  }
  if (fromId === toId) {
    return { success: false, error: "Source and destination must differ" };
  }

  const fromChain = resolveAppKitChain(fromId);
  const toChain = resolveAppKitChain(toId);
  if (!fromChain || !toChain) {
    return {
      success: false,
      error: `Unknown chain. Use an App Kit chain id such as Ethereum, Arc, or Solana.`,
    };
  }
  if (fromChain.cctp == null || toChain.cctp == null) {
    return {
      success: false,
      error: `CCTP bridge is not available for ${fromChain.name} → ${toChain.name}`,
    };
  }

  let fromAdapter;
  let toAdapter;
  try {
    fromAdapter = adapterForAppKitChain(fromChain);
    toAdapter =
      fromChain.type === toChain.type
        ? fromAdapter
        : adapterForAppKitChain(toChain);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create wallet adapter";
    return { success: false, error: message };
  }

  const kit = getAppKit();

  try {
    let result = await kit.bridge({
      from: { adapter: fromAdapter, chain: fromChain as BridgeChain },
      to: { adapter: toAdapter, chain: toChain as BridgeChain },
      amount,
      token: "USDC",
      config: {
        // Prefer SLOW on testnet so small faucet amounts avoid FAST fee reverts.
        transferSpeed: fromChain.isTestnet || toChain.isTestnet ? "SLOW" : "FAST",
      },
    });

    if (result.state === "error") {
      const failedStep = result.steps.find((step) => step.error);
      if (failedStep?.error && isRetryableError(failedStep.error)) {
        result = await kit.retryBridge(result, {
          from: fromAdapter,
          to: toAdapter,
        });
      }
    }

    if (result.state === "error") {
      return {
        success: false,
        error: extractErrorMessage(result),
        state: result.state,
        steps: summarizeSteps(result.steps),
      };
    }

    return {
      success: true,
      state: result.state,
      amount: result.amount,
      token: result.token,
      direction: params.direction,
      source: {
        chain: result.source.chain.name,
        address: result.source.address,
      },
      destination: {
        chain: result.destination.chain.name,
        address: result.destination.address,
      },
      steps: summarizeSteps(result.steps),
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected bridge error";
    return { success: false, error: message };
  }
}
