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

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ensureCloneWallet } from "@/lib/wallet/clone-wallet";
import {
  isAllowedSignupEmail,
  isAllowedSignupHost,
  SIGNUP_DOMAIN,
  SIGNUP_DOMAIN_ERROR,
  SIGNUP_HOST_ERROR,
} from "@/lib/auth/signup-domain";

export function SignUpForm({
  className,
  ...props
}: React.ComponentPropsWithoutRef<"div">) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [repeatPassword, setRepeatPassword] = useState("");
  const [walletPassphrase, setWalletPassphrase] = useState("");
  const [repeatWalletPassphrase, setRepeatWalletPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);

    if (password !== repeatPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    if (walletPassphrase !== repeatWalletPassphrase) {
      setError("Wallet passphrases do not match");
      setIsLoading(false);
      return;
    }

    if (walletPassphrase.trim().length < 8) {
      setError("Wallet passphrase must be at least 8 characters");
      setIsLoading(false);
      return;
    }

    if (!isAllowedSignupHost(window.location.host)) {
      setError(SIGNUP_HOST_ERROR);
      setIsLoading(false);
      return;
    }

    if (!isAllowedSignupEmail(email)) {
      setError(SIGNUP_DOMAIN_ERROR);
      setIsLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard`,
        },
      });
      if (error) throw error;

      // If user is created, initialize wallets in the background
      if (data.user) {
        try {
          await ensureCloneWallet(supabase, data.user.id, walletPassphrase);
        } catch (walletError) {
          throw new Error(
            walletError instanceof Error
              ? walletError.message
              : "Could not create the clone wallet."
          );
        }
      }

      router.push("/dashboard");
    } catch (error: unknown) {
      setError(error instanceof Error ? error.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Sign up</CardTitle>
          <CardDescription>
            Create a new account with an @{SIGNUP_DOMAIN} email
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSignUp}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={`you@${SIGNUP_DOMAIN}`}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password">Password</Label>
                </div>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="repeat-password">Repeat Password</Label>
                </div>
                <Input
                  id="repeat-password"
                  type="password"
                  required
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="wallet-passphrase">Wallet passphrase</Label>
                <Input
                  id="wallet-passphrase"
                  type="password"
                  autoComplete="off"
                  required
                  value={walletPassphrase}
                  onChange={(e) => setWalletPassphrase(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Encrypts the clone wallet key in this browser. It is separate from your account password.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="repeat-wallet-passphrase">Repeat wallet passphrase</Label>
                <Input
                  id="repeat-wallet-passphrase"
                  type="password"
                  autoComplete="off"
                  required
                  value={repeatWalletPassphrase}
                  onChange={(e) => setRepeatWalletPassphrase(e.target.value)}
                />
              </div>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? "Creating an account..." : "Sign up"}
              </Button>
            </div>
            <div className="mt-4 text-center text-sm">
              Already have an account?{" "}
              <Link href="/auth/login" className="underline underline-offset-4">
                Login
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
