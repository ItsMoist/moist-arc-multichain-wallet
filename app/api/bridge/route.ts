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
import { LOCAL_APP_CHAINS } from "@/lib/circle/app-kit";
import {
  BRIDGE_DIRECTIONS,
  bridgeUsdc,
  isBridgeDirection,
  type BridgeDirection,
} from "@/lib/circle/bridge";
import { createClient } from "@/lib/supabase/server";

const BRIDGE_CHAINS = LOCAL_APP_CHAINS.map((id) => ({
  id,
  name: id,
  type: "evm" as const,
  testnet: false,
}));

export async function GET() {
  return NextResponse.json({
    chains: BRIDGE_CHAINS,
    directions: BRIDGE_DIRECTIONS,
  });
}

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { amount, direction, from, to } = body as {
      amount?: string;
      direction?: string;
      from?: string;
      to?: string;
    };

    if (!amount || typeof amount !== "string") {
      return NextResponse.json(
        { error: "Missing required field: amount" },
        { status: 400 }
      );
    }

    const hasPair =
      typeof from === "string" &&
      from.length > 0 &&
      typeof to === "string" &&
      to.length > 0;
    const hasDirection =
      typeof direction === "string" && isBridgeDirection(direction);

    if (!hasPair && !hasDirection) {
      return NextResponse.json(
        {
          error:
            "Provide from and to as Arc, Ethereum, Arbitrum, or Base, or a mainnet direction such as arc-to-ethereum",
        },
        { status: 400 }
      );
    }

    const result = await bridgeUsdc({
      amount,
      direction: hasDirection ? (direction as BridgeDirection) : undefined,
      from: hasPair ? from : undefined,
      to: hasPair ? to : undefined,
    });

    if (!result.success) {
      return NextResponse.json(
        {
          error: result.error,
          state: result.state,
          steps: result.steps,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error in bridge:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
