import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
    key: (index) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  },
};
globalThis.localStorage = globalThis.window.localStorage;
globalThis.btoa = (value) => Buffer.from(value, "binary").toString("base64");
globalThis.atob = (value) => Buffer.from(value, "base64").toString("binary");

const {
  createCloneWallet,
  encryptAndStoreCloneWallet,
  getCloneWalletStorageState,
  loadCloneWalletForAddress,
  lockCloneWallets,
  unlockCloneWallet,
} = await import("../lib/wallet/clone-wallet.ts");

const userId = "user-1";
const passphrase = "correct horse";
const wallet = createCloneWallet();

assert.equal(getCloneWalletStorageState(userId), "missing");
await encryptAndStoreCloneWallet(userId, wallet, passphrase);

const raw = store.get(`moist.cloneWallet.${userId}`);
assert.ok(raw);
assert.equal(raw.includes(wallet.privateKey), false);
assert.equal(JSON.parse(raw).version, 2);
assert.equal(getCloneWalletStorageState(userId), "unlocked");
assert.equal(loadCloneWalletForAddress(wallet.address)?.privateKey, wallet.privateKey);

lockCloneWallets();
assert.equal(getCloneWalletStorageState(userId), "locked");
assert.equal(loadCloneWalletForAddress(wallet.address), null);

await assert.rejects(() => unlockCloneWallet(userId, "wrong-pass"), /Wrong wallet passphrase/);

const unlocked = await unlockCloneWallet(userId, passphrase);
assert.equal(unlocked.address, wallet.address);
assert.equal(privateKeyToAccount(unlocked.privateKey).address, wallet.address);

const legacyKey = generatePrivateKey();
const legacyAccount = privateKeyToAccount(legacyKey);
store.set(
  "moist.cloneWallet.user-2",
  JSON.stringify({ address: legacyAccount.address, privateKey: legacyKey })
);
assert.equal(getCloneWalletStorageState("user-2"), "legacy");
await unlockCloneWallet("user-2", passphrase);
const migrated = JSON.parse(store.get("moist.cloneWallet.user-2"));
assert.equal(migrated.version, 2);
assert.equal(JSON.stringify(migrated).includes(legacyKey), false);

console.log("clone wallet crypto checks passed");
