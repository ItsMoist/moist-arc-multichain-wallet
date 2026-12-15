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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertCircleIcon } from "lucide-react";
import { toast } from "sonner";
import { SUPPORTED_CHAINS, type SupportedChain } from "@/lib/chain-config";

function isValidAmount(amount: string): boolean {
  const value = parseFloat(amount);
  return !Number.isNaN(value) && value > 0 && value <= 1_000_000_000;
}

function isAddress(value: string): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(value.trim());
}

export function SendForm({
  chain: chainProp = "Arc",
  onChainChange,
}: {
  chain?: SupportedChain;
  onChainChange?: (chain: SupportedChain) => void;
}) {
  const [chain, setChain] = useState<SupportedChain>(chainProp);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setChain(chainProp);
  }, [chainProp]);

  const selectChain = (next: SupportedChain) => {
    setChain(next);
    onChainChange?.(next);
  };

  const handleSend = async () => {
    if (!isAddress(to)) {
      toast.error("Enter a valid recipient address");
      return;
    }
    if (!isValidAmount(amount)) {
      toast.error("Enter a valid USDC amount greater than 0");
      return;
    }

    setLoading(true);
    const progressToast = toast.loading("Sending USDC...", {
      description: `Submitting on ${chain}.`,
    });

    try {
      const response = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: to.trim(),
          amount,
          token: "USDC",
          chain,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Send failed");
      }

      setAmount("");
      setTo("");
      const txHash = data.result?.txHash as string | undefined;
      toast.success("Send submitted", {
        id: progressToast,
        description: txHash
          ? `${amount} USDC on ${chain}. ${txHash}`
          : `${amount} USDC on ${chain}.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Send failed";
      toast.error("Send failed", {
        id: progressToast,
        description: message,
      });
    } finally {
      setLoading(false);
    }
  };

  const canSend = isValidAmount(amount) && isAddress(to);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Chain</Label>
        <div className="flex flex-wrap gap-2">
          {SUPPORTED_CHAINS.map((option) => (
            <Button
              key={option.value}
              variant={chain === option.value ? "default" : "outline"}
              onClick={() => selectChain(option.value)}
              disabled={loading}
            >
              {option.label}
            </Button>
          ))}
        </div>
      </div>

      <Alert>
        <AlertCircleIcon className="h-4 w-4" />
        <AlertTitle>Send USDC (App Kit)</AlertTitle>
        <AlertDescription>
          Mainnet USDC on Arc, Ethereum, Arbitrum, or Base. Uses the server
          private-key adapter. Arc gas is USDC. Ethereum, Arbitrum, and Base
          gas is ETH.
        </AlertDescription>
      </Alert>

      <div className="space-y-2">
        <Label htmlFor="send-to">Recipient</Label>
        <Input
          id="send-to"
          type="text"
          placeholder="0x..."
          className="w-full"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          disabled={loading}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="send-amount">Amount (USDC)</Label>
        <Input
          id="send-amount"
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
        onClick={handleSend}
        disabled={loading || !canSend}
        className="w-full"
      >
        {loading ? "Sending..." : `Send USDC on ${chain}`}
      </Button>
    </div>
  );
}
