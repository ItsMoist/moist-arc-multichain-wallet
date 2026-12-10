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

/**
 * Creates EOA wallets for Gateway signing on Arc, Ethereum, Arbitrum, and Base mainnet.
 * Circle derives the same address on each of those EVM chains.
 * These wallets sign Gateway burn intents and must deposit funds to Gateway.
 */

import { createClient } from "@/lib/supabase/server";
import { circleCredentialErrorMessage } from "@/lib/circle/credentials";
import {
  CIRCLE_EVM_MAINNET_BLOCKCHAINS,
  circleDeveloperSdk,
} from "@/lib/circle/sdk";

export interface GatewayEOAWallet {
  chain: string;
  address: string;
  walletId: string;
  name: string;
}

/**
 * Create one EOA wallet on Arc, Ethereum, Arbitrum, and Base mainnet.
 * Circle derives the same address on each of those chains.
 */
export async function generateGatewayEOAWallet(walletSetId: string): Promise<GatewayEOAWallet> {
  const credentialError = circleCredentialErrorMessage();
  if (credentialError) {
    throw new Error(credentialError);
  }

  const response = await circleDeveloperSdk.createWallets({
    walletSetId,
    accountType: "EOA",
    blockchains: CIRCLE_EVM_MAINNET_BLOCKCHAINS,
    count: 1,
  });

  if (!response.data?.wallets || response.data.wallets.length === 0) {
    throw new Error("Failed to create Gateway EOA wallet via Circle SDK");
  }

  const wallet = response.data.wallets[0];
  console.log(`Created Gateway EOA wallet ${wallet.address} via Circle SDK`);

  return {
    chain: wallet.blockchain,
    address: wallet.address,
    walletId: wallet.id,
    name: wallet.name || "Gateway Signer (Multichain)",
  };
}

/**
 * Create a Gateway EOA wallet for a user on Arc, Ethereum, Arbitrum, and Base.
 */
export async function storeGatewayEOAWalletForUser(userId: string, walletSetId: string) {
  const supabase = await createClient();

  // Create one EOA wallet in the wallet set
  const wallet = await generateGatewayEOAWallet(walletSetId);

  // Store wallet information in database - one record for the multichain wallet
  const insertData = {
    user_id: userId,
    name: wallet.name,
    address: wallet.address,
    wallet_address: wallet.address, // For compatibility with existing schema
    blockchain: "MULTICHAIN", // One address on Arc, Ethereum, Arbitrum, and Base
    type: "gateway_signer",
    circle_wallet_id: wallet.walletId,
    wallet_set_id: walletSetId,
  };

  const { data, error } = await supabase
    .from("wallets")
    .insert([insertData])
    .select();

  if (error) {
    console.error("Error storing Gateway EOA wallet:", error);
    throw error;
  }

  console.log(
    `Stored Gateway EOA wallet for user ${userId} with address ${wallet.address}`
  );
  return data;
}

/**
 * Get Gateway EOA wallet ID for a user (works for all blockchains)
 * Returns the Circle wallet ID which can be used with Circle SDK for transactions
 */
export async function getGatewayEOAWalletId(
  userId: string,
  blockchain: string
): Promise<{ walletId: string; address: string }> {
  const supabase = await createClient();

  // Get the multichain EOA wallet (blockchain = "MULTICHAIN")
  const { data, error } = await supabase
    .from("wallets")
    .select("circle_wallet_id, address")
    .eq("user_id", userId)
    .eq("type", "gateway_signer")
    .single();

  if (error || !data) {
    throw new Error(`Gateway EOA wallet not found for user ${userId}`);
  }

  return {
    walletId: data.circle_wallet_id,
    address: data.address,
  };
}

/**
 * Get or create Gateway EOA wallet for a user
 * If wallet doesn't exist, creates it for the user using their SCA wallet set
 */
export async function getOrCreateGatewayEOAWallet(
  userId: string,
  blockchain: string
): Promise<{ walletId: string; address: string }> {
  try {
    // Try to get existing wallet
    return await getGatewayEOAWalletId(userId, blockchain);
  } catch (error) {
    // Wallet doesn't exist, create it using the user's existing wallet set
    console.log(`Creating Gateway EOA wallet for user ${userId}`);
    
    const supabase = await createClient();
    
    // Get the user's existing wallet_set_id from their SCA wallets
    const { data: scaWallet, error: scaError } = await supabase
      .from("wallets")
      .select("wallet_set_id")
      .eq("user_id", userId)
      .eq("type", "sca")
      .limit(1)
      .single();
    
    if (scaError || !scaWallet) {
      throw new Error(`No SCA wallet found for user ${userId}. Cannot create EOA wallet.`);
    }
    
    await storeGatewayEOAWalletForUser(userId, scaWallet.wallet_set_id);
    
    // Now get the newly created wallet
    return await getGatewayEOAWalletId(userId, blockchain);
  }
}
