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

import { NextRequest, NextResponse } from "next/server";
import { isAddress, type Address } from "viem";
import type { SendParams } from "@circle-fin/app-kit";
import {
  adapterForAppKitChain,
  getAppKit,
  listAppKitChains,
  resolveAppKitChain,
} from "@/lib/circle/app-kit";
import { createClient } from "@/lib/supabase/server";

const TOKEN_ALIASES = ["USDC", "USDT", "NATIVE", "EURC"] as const;

function isSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { to, amount, token = "USDC", chain = "Arc" } =
    await req.json();

  try {
    if (!to || !amount) {
      return NextResponse.json(
        { error: "Missing required fields: to, amount" },
        { status: 400 }
      );
    }

    const resolvedChain = resolveAppKitChain(chain);
    if (!resolvedChain) {
      return NextResponse.json(
        {
          error: `Unknown chain: ${chain}`,
          chains: listAppKitChains().map((item) => item.id),
        },
        { status: 400 }
      );
    }

    const validRecipient =
      resolvedChain.type === "solana" ? isSolanaAddress(to) : isAddress(to);
    if (!validRecipient) {
      return NextResponse.json(
        { error: `Invalid recipient address: ${to}` },
        { status: 400 }
      );
    }

    const isTokenAlias = (TOKEN_ALIASES as readonly string[]).includes(token);
    const validToken =
      isTokenAlias ||
      (resolvedChain.type === "solana"
        ? isSolanaAddress(token)
        : isAddress(token));
    if (!validToken) {
      return NextResponse.json(
        { error: `Invalid token: ${token}` },
        { status: 400 }
      );
    }

    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      return NextResponse.json(
        { error: "Amount must be a positive number" },
        { status: 400 }
      );
    }

    const adapter = adapterForAppKitChain(resolvedChain);
    const appKit = getAppKit();

    const sendParams: SendParams = {
      from: {
        adapter,
        chain: resolvedChain as SendParams["from"]["chain"],
      },
      to: to as Address,
      amount: parsedAmount.toString(),
      token: token as SendParams["token"],
    };

    const estimate = await appKit.estimateSend(sendParams);
    const result = await appKit.send(sendParams);

    await supabase.from("transaction_history").insert([
      {
        user_id: user.id,
        chain,
        tx_type: "send",
        amount: parsedAmount,
        tx_hash: result.txHash ?? null,
        status: result.state === "success" ? "success" : "failed",
        reason: result.state === "success" ? null : JSON.stringify(result),
        created_at: new Date().toISOString(),
      },
    ]);

    return NextResponse.json({
      success: result.state === "success",
      estimate,
      result,
    });
  } catch (error: unknown) {
    console.error("Error in send:", error);
    const message = error instanceof Error ? error.message : "Unknown error";

    try {
      await supabase.from("transaction_history").insert([
        {
          user_id: user.id,
          chain: chain ?? null,
          tx_type: "send",
          amount: parseFloat(amount) || 0,
          status: "failed",
          reason: message,
          created_at: new Date().toISOString(),
        },
      ]);
    } catch (dbError) {
      console.error("Error logging failed transaction:", dbError);
    }

    return NextResponse.json(
      { error: message || "Internal server error" },
      { status: 500 }
    );
  }
}
