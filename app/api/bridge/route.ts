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
import { listAppKitChains } from "@/lib/circle/app-kit";
import {
  bridgeUsdc,
  type BridgeDirection,
} from "@/lib/circle/bridge";

const VALID_DIRECTIONS: BridgeDirection[] = [
  "sepolia-to-arc",
  "arc-to-sepolia",
];

export async function GET() {
  return NextResponse.json({
    chains: listAppKitChains().filter((chain) => chain.bridgeable),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { amount, direction, from, to } = body as {
      amount?: string;
      direction?: BridgeDirection;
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
      typeof direction === "string" && VALID_DIRECTIONS.includes(direction);

    if (!hasPair && !hasDirection) {
      return NextResponse.json(
        {
          error:
            "Provide from and to chain ids, or direction sepolia-to-arc / arc-to-sepolia",
        },
        { status: 400 }
      );
    }

    const result = await bridgeUsdc({
      amount,
      direction: hasDirection ? direction : undefined,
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
