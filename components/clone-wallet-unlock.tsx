"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import {
  getCloneWalletStorageState,
  unlockCloneWallet,
  type CloneWalletStorageState,
} from "@/lib/wallet/clone-wallet";

export function CloneWalletUnlock({ onUnlocked }: { onUnlocked?: () => void }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [state, setState] = useState<CloneWalletStorageState>("missing");
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      setState(getCloneWalletStorageState(user.id));
    };
    void load();
  }, []);

  if (!userId || state === "missing" || state === "unlocked") {
    return null;
  }

  const handleUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await unlockCloneWallet(userId, passphrase);
      setState("unlocked");
      setPassphrase("");
      onUnlocked?.();
    } catch (unlockError) {
      setError(
        unlockError instanceof Error
          ? unlockError.message
          : "Could not unlock the clone wallet."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleUnlock}
      className="w-full rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950/40"
    >
      <p className="text-sm font-medium">
        {state === "legacy"
          ? "Protect the clone wallet key"
          : "Unlock the clone wallet"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {state === "legacy"
          ? "This browser still has an unencrypted key. Set a passphrase to encrypt it before signing."
          : "The private key stays encrypted in this browser until you enter the wallet passphrase."}
      </p>
      <div className="mt-3 grid gap-2">
        <Label htmlFor="clone-wallet-passphrase">Wallet passphrase</Label>
        <Input
          id="clone-wallet-passphrase"
          type="password"
          autoComplete="off"
          value={passphrase}
          onChange={(event) => setPassphrase(event.target.value)}
          required
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
      <Button type="submit" className="mt-3" disabled={busy}>
        {busy ? "Unlocking..." : state === "legacy" ? "Encrypt and unlock" : "Unlock"}
      </Button>
    </form>
  );
}
