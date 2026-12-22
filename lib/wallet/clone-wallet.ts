/**
 * SPDX-License-Identifier: Apache-2.0
 *
 * One locally generated account used on every supported EVM chain.
 * The private key is encrypted in the browser with a wallet passphrase.
 * The database stores only the address. The unlocked key stays in memory.
 */

import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CloneWallet = {
  address: `0x${string}`;
  privateKey: `0x${string}`;
};

export type CloneWalletStorageState =
  | "missing"
  | "legacy"
  | "locked"
  | "unlocked";

type EncryptedCloneWallet = {
  version: 2;
  address: `0x${string}`;
  salt: string;
  iv: string;
  ciphertext: string;
};

type LegacyCloneWallet = {
  address: string;
  privateKey: string;
};

const STORAGE_PREFIX = "moist.cloneWallet.";
const PBKDF2_ITERATIONS = 210_000;
const MIN_PASSPHRASE_LENGTH = 8;

const unlockedWallets = new Map<string, CloneWallet>();

export function createCloneWallet(): CloneWallet {
  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  return { address: account.address, privateKey };
}

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function assertPassphrase(passphrase: string) {
  if (passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(
      `Wallet passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters.`
    );
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

async function deriveKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );

  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function readStoredRecord(userId: string): EncryptedCloneWallet | LegacyCloneWallet | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(storageKey(userId));
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedCloneWallet & LegacyCloneWallet>;
    if (parsed.version === 2 && parsed.address && parsed.salt && parsed.iv && parsed.ciphertext) {
      return parsed as EncryptedCloneWallet;
    }
    if (parsed.address && parsed.privateKey) {
      return parsed as LegacyCloneWallet;
    }
    return null;
  } catch {
    return null;
  }
}

export function getCloneWalletStorageState(userId: string): CloneWalletStorageState {
  if (unlockedWallets.has(userId)) return "unlocked";
  const stored = readStoredRecord(userId);
  if (!stored) return "missing";
  if ("privateKey" in stored) return "legacy";
  return "locked";
}

export function getUnlockedCloneWallet(userId: string): CloneWallet | null {
  return unlockedWallets.get(userId) ?? null;
}

export function lockCloneWallets() {
  unlockedWallets.clear();
}

export async function encryptAndStoreCloneWallet(
  userId: string,
  wallet: CloneWallet,
  passphrase: string
) {
  if (typeof window === "undefined") {
    throw new Error("Clone wallet storage is only available in the browser.");
  }
  assertPassphrase(passphrase);

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: new TextEncoder().encode(wallet.address.toLowerCase()),
    },
    key,
    new TextEncoder().encode(wallet.privateKey)
  );

  const record: EncryptedCloneWallet = {
    version: 2,
    address: wallet.address,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
  };

  window.localStorage.setItem(storageKey(userId), JSON.stringify(record));
  unlockedWallets.set(userId, wallet);
}

export async function unlockCloneWallet(
  userId: string,
  passphrase: string
): Promise<CloneWallet> {
  assertPassphrase(passphrase);
  const stored = readStoredRecord(userId);
  if (!stored) {
    throw new Error("No clone wallet key is stored in this browser.");
  }

  if ("privateKey" in stored) {
    const account = privateKeyToAccount(stored.privateKey as `0x${string}`);
    if (account.address.toLowerCase() !== stored.address.toLowerCase()) {
      throw new Error("Stored clone wallet key does not match its address.");
    }
    const wallet = {
      address: account.address,
      privateKey: stored.privateKey as `0x${string}`,
    };
    await encryptAndStoreCloneWallet(userId, wallet, passphrase);
    return wallet;
  }

  try {
    const key = await deriveKey(passphrase, base64ToBytes(stored.salt));
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: base64ToBytes(stored.iv),
        additionalData: new TextEncoder().encode(stored.address.toLowerCase()),
      },
      key,
      base64ToBytes(stored.ciphertext)
    );
    const privateKey = new TextDecoder().decode(plaintext) as `0x${string}`;
    const account = privateKeyToAccount(privateKey);
    if (account.address.toLowerCase() !== stored.address.toLowerCase()) {
      throw new Error("Unlocked clone wallet key does not match its address.");
    }
    const wallet = { address: account.address, privateKey };
    unlockedWallets.set(userId, wallet);
    return wallet;
  } catch (error) {
    if (error instanceof Error && error.message.includes("does not match")) {
      throw error;
    }
    throw new Error("Wrong wallet passphrase.");
  }
}

export function loadCloneWalletForAddress(address: string): CloneWallet | null {
  const target = address.toLowerCase();
  for (const wallet of unlockedWallets.values()) {
    if (wallet.address.toLowerCase() === target) return wallet;
  }
  return null;
}

export function findCloneWalletUserIdForAddress(address: string): string | null {
  if (typeof window === "undefined") return null;
  const target = address.toLowerCase();

  for (const [userId, wallet] of unlockedWallets.entries()) {
    if (wallet.address.toLowerCase() === target) return userId;
  }

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key?.startsWith(STORAGE_PREFIX)) continue;
    const userId = key.slice(STORAGE_PREFIX.length);
    const stored = readStoredRecord(userId);
    if (stored?.address.toLowerCase() === target) return userId;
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
  userId: string,
  passphrase: string
): Promise<CloneWallet> {
  const state = getCloneWalletStorageState(userId);
  let wallet: CloneWallet;

  switch (state) {
    case "unlocked":
      wallet = getUnlockedCloneWallet(userId)!;
      break;
    case "locked":
    case "legacy":
      wallet = await unlockCloneWallet(userId, passphrase);
      break;
    case "missing":
      wallet = createCloneWallet();
      await encryptAndStoreCloneWallet(userId, wallet, passphrase);
      break;
    default: {
      const exhaustive: never = state;
      throw new Error(`Unhandled clone wallet state: ${exhaustive}`);
    }
  }

  await persistCloneWallet(supabase, userId, wallet);
  return wallet;
}
