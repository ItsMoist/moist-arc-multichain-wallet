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

"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { SUPPORTED_CHAINS, type SupportedChain } from "@/lib/chain-config";

type BridgeChainOption = {
  id: string;
  name: string;
  type: string;
  testnet: boolean;
};

const MAINNET_BRIDGE_IDS = new Set<SupportedChain>([
  "Arc",
  "Ethereum",
  "Arbitrum",
  "Base",
]);

const FALLBACK_CHAINS: BridgeChainOption[] = SUPPORTED_CHAINS.filter((chain) =>
  MAINNET_BRIDGE_IDS.has(chain.value as SupportedChain)
).map((chain) => ({
  id: chain.value,
  name: chain.label,
  type: "evm",
  testnet: false,
}));

type BridgeStepSummary = {
  name: string;
  state: string;
  txHash?: string;
  explorerUrl?: string;
  errorMessage?: string;
};

function isValidAmount(amount: string): boolean {
  const value = parseFloat(amount);
  return !Number.isNaN(value) && value > 0 && value <= 1_000_000_000;
}

function mainnetOptions(chains: BridgeChainOption[]): BridgeChainOption[] {
  const filtered = chains.filter(
    (chain) =>
      chain.type === "evm" &&
      chain.testnet === false &&
      MAINNET_BRIDGE_IDS.has(chain.id as SupportedChain)
  );
  return filtered.length > 0 ? filtered : FALLBACK_CHAINS;
}

export function BridgeForm() {
  const [chains, setChains] = useState<BridgeChainOption[]>(FALLBACK_CHAINS);
  const [fromChain, setFromChain] = useState("Arc");
  const [toChain, setToChain] = useState("Ethereum");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [steps, setSteps] = useState<BridgeStepSummary[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/bridge")
      .then((response) => response.json())
      .then((data: { chains?: BridgeChainOption[] }) => {
        if (cancelled || !Array.isArray(data.chains)) {
          return;
        }
        setChains(mainnetOptions(data.chains));
      })
      .catch(() => {
        setChains(FALLBACK_CHAINS);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleBridge = async () => {
    if (!isValidAmount(amount)) {
      toast.error("Enter a valid USDC amount greater than 0");
      return;
    }

    setLoading(true);
    setSteps([]);
    const progressToast = toast.loading("Starting CCTP bridge...", {
      description: "Approve, burn, attest, then mint can take a few minutes.",
    });

    try {
      const response = await fetch("/api/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount, from: fromChain, to: toChain }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (Array.isArray(data.steps)) {
          setSteps(data.steps);
        }
        throw new Error(data.error || "Bridge failed");
      }

      setSteps(data.steps ?? []);
      setAmount("");
      toast.success("Bridge successful", {
        id: progressToast,
        description: `Bridged ${data.amount} ${data.token} (${data.state})`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Bridge failed";
      toast.error("Bridge failed", {
        id: progressToast,
        description: message,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="bridge-from">From</Label>
        <Select
          value={fromChain}
          onValueChange={setFromChain}
          disabled={loading}
        >
          <SelectTrigger id="bridge-from" className="w-full">
            <SelectValue placeholder="Source chain" />
          </SelectTrigger>
          <SelectContent>
            {chains.map((chain) => (
              <SelectItem key={chain.id} value={chain.id}>
                {chain.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="bridge-to">To</Label>
        <Select value={toChain} onValueChange={setToChain} disabled={loading}>
          <SelectTrigger id="bridge-to" className="w-full">
            <SelectValue placeholder="Destination chain" />
          </SelectTrigger>
          <SelectContent>
            {chains.map((chain) => (
              <SelectItem key={chain.id} value={chain.id}>
                {chain.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Alert>
        <AlertCircleIcon className="h-4 w-4" />
        <AlertTitle>CCTP bridge (App Kit)</AlertTitle>
        <AlertDescription>
          Mainnet USDC between Arc, Ethereum, Arbitrum, and Base. Uses the server
          private-key adapter. Fund USDC on the source chain. Arc gas is USDC.
          Ethereum, Arbitrum, and Base gas is ETH.
        </AlertDescription>
      </Alert>

      <div className="space-y-2">
        <Label htmlFor="bridge-amount">Amount (USDC)</Label>
        <Input
          id="bridge-amount"
          type="number"
          step="0.01"
          min="0.01"
          placeholder="1.00"
          className="w-full"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={loading}
        />
      </div>

      <Button
        onClick={handleBridge}
        disabled={loading || !isValidAmount(amount) || fromChain === toChain}
        className="w-full"
      >
        {loading ? "Bridging..." : "Bridge USDC"}
      </Button>

      {steps.length > 0 && (
        <div className="space-y-2 rounded-md border p-3 text-sm">
          <p className="font-medium">Bridge steps</p>
          <ul className="space-y-2">
            {steps.map((step) => (
              <li key={`${step.name}-${step.txHash ?? step.state}`}>
                <span className="font-medium">{step.name}</span>
                {": "}
                <span className="text-muted-foreground">{step.state}</span>
                {step.explorerUrl && (
                  <>
                    {" · "}
                    <a
                      href={step.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      Explorer
                    </a>
                  </>
                )}
                {step.errorMessage && (
                  <p className="text-xs text-red-500">{step.errorMessage}</p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
