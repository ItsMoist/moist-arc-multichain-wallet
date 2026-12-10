/**
 * SPDX-License-Identifier: Apache-2.0
 *
 * One locally generated account used on every supported EVM chain.
 * The private key stays in the browser. The database stores only the address.
 */

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CloneWallet = {
  address: `0x${string}`;
  privateKey: `0x${string}`;
};

const STORAGE_PREFIX = "moist.cloneWallet.";

export function createCloneWallet(): CloneWallet {
  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  return { address: account.address, privateKey };
}

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export function storeCloneWallet(userId: string, wallet: CloneWallet) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(userId), JSON.stringify(wallet));
}

export function loadCloneWallet(userId: string): CloneWallet | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(storageKey(userId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<CloneWallet>;
    if (!parsed.address || !parsed.privateKey) return null;
    if (!parsed.address.startsWith("0x") || !parsed.privateKey.startsWith("0x")) {
      return null;
    }
    return {
      address: parsed.address,
      privateKey: parsed.privateKey,
    };
  } catch {
    return null;
  }
}

export function loadCloneWalletForAddress(address: string): CloneWallet | null {
  if (typeof window === "undefined") return null;
  const target = address.toLowerCase();
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key?.startsWith(STORAGE_PREFIX)) continue;
    const wallet = loadCloneWallet(key.slice(STORAGE_PREFIX.length));
    if (wallet?.address.toLowerCase() === target) return wallet;
  }
  return null;
}

export async function persistCloneWallet(
  supabase: SupabaseClient,
  userId: string,
  wallet: CloneWallet
) {
  const { data: existing, error: lookupError } = await supabase
    .from("wallets")
    .select("id")
    .eq("user_id", userId)
    .eq("type", "clone")
    .limit(1);

  if (lookupError) throw lookupError;
  if (existing && existing.length > 0) return;

  const { error } = await supabase.from("wallets").insert({
    user_id: userId,
    circle_wallet_id: `clone:${wallet.address.toLowerCase()}`,
    wallet_set_id: "local-clone",
    wallet_address: wallet.address,
    address: wallet.address,
    blockchain: "MULTICHAIN",
    type: "clone",
    name: "Clone Wallet",
  });

  if (error) throw error;
}

export async function ensureCloneWallet(
  supabase: SupabaseClient,
  userId: string
): Promise<CloneWallet> {
  const wallet = loadCloneWallet(userId) ?? createCloneWallet();
  storeCloneWallet(userId, wallet);
  await persistCloneWallet(supabase, userId, wallet);
  return wallet;
}
