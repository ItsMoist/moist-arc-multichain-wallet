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
import {
  CIRCLE_EVM_MAINNET_BLOCKCHAINS,
  circleDeveloperSdk,
} from "@/lib/circle/sdk";
import { createClient } from "@/lib/supabase/server";
import {
  formatCircleClientError,
  isCircleHttpError,
  redactCircleSecrets,
} from "@/lib/circle/credentials";
import { getCircleWalletsAppKitAdapter } from "@/lib/circle/circle-wallets-adapter";

function missingCircleCredentialResponse() {
  try {
    getCircleWalletsAppKitAdapter();
    return null;
  } catch (error) {
    const message = redactCircleSecrets(
      error instanceof Error
        ? error.message
        : "Circle credentials are not configured.",
    );
    console.error(`Wallet set creation failed: ${message}`);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

function walletSetFailureResponse(error: unknown) {
  if (isCircleHttpError(error)) {
    const formatted = formatCircleClientError(error);
    console.error(`Wallet set creation failed: ${formatted.error}`);
    return NextResponse.json(formatted, { status: 500 });
  }

  const message =
    error instanceof Error
      ? redactCircleSecrets(error.message)
      : "Failed to create wallet set";
  console.error(`Wallet set creation failed: ${message}`);
  return NextResponse.json(
    { error: message || "Failed to create wallet set" },
    { status: 500 },
  );
}

export async function PUT(req: NextRequest) {
  const credentials = missingCircleCredentialResponse();
  if (credentials) return credentials;

  try {
    const body = await req.json().catch(() => null);
    const entityName =
      body && typeof body === "object" && "entityName" in body && typeof body.entityName === "string"
        ? body.entityName.trim()
        : "";

    if (!entityName) {
      return NextResponse.json(
        { error: "entityName is required" },
        { status: 400 }
      );
    }

    const response = await circleDeveloperSdk.createWalletSet({
      name: entityName,
    });

    if (!response.data?.walletSet) {
      return NextResponse.json(
        { error: "The response did not include a valid wallet set" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ...response.data.walletSet }, { status: 201 });
  } catch (error: unknown) {
    return walletSetFailureResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Check if wallet set already exists for this user
    const { data: existingWallets } = await supabase
      .from("wallets")
      .select("wallet_set_id")
      .eq("user_id", user.id)
      .limit(1);

    if (existingWallets && existingWallets.length > 0) {
      return NextResponse.json({
        success: true,
        message: "Wallet set already exists for this user",
      });
    }

    const credentials = missingCircleCredentialResponse();
    if (credentials) return credentials;

    // Create wallet set
    const walletSetResponse = await circleDeveloperSdk.createWalletSet({
      name: `User ${user.id.substring(0, 8)} - Wallet Set`,
    });

    if (!walletSetResponse.data?.walletSet) {
      throw new Error("Failed to create wallet set");
    }

    const walletSetId = walletSetResponse.data.walletSet.id;

    // Create one SCA wallet on Arc, Ethereum, Arbitrum, and Base mainnet.
    const walletsResponse = await circleDeveloperSdk.createWallets({
      accountType: "SCA",
      blockchains: CIRCLE_EVM_MAINNET_BLOCKCHAINS,
      count: 1,
      walletSetId,
    });

    if (!walletsResponse.data?.wallets || walletsResponse.data.wallets.length === 0) {
      throw new Error("Failed to create wallet");
    }

    // Store ONE multichain wallet in database
    const wallet = walletsResponse.data.wallets[0];
    const walletRecords = [{
      user_id: user.id,
      circle_wallet_id: wallet.id,
      wallet_set_id: walletSetId,
      wallet_address: wallet.address,
      address: wallet.address,
      blockchain: "MULTICHAIN", // One address on Arc, Ethereum, Arbitrum, and Base
      type: "sca",
      name: "Multichain Wallet",
    }];

    const { error: insertError } = await supabase
      .from("wallets")
      .insert(walletRecords);

    if (insertError) {
      console.error("Error storing wallets in database:", insertError);
      throw insertError;
    }

    return NextResponse.json({
      success: true,
      walletSetId,
      wallets: walletRecords,
    });
  } catch (error: unknown) {
    return walletSetFailureResponse(error);
  }
}
