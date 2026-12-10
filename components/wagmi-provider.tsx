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
import { WagmiProvider as WagmiCoreProvider, createConfig } from "wagmi";
import { http } from '@wagmi/core'
import { defineChain } from "viem";
import { mainnet, polygon, arbitrum, base, optimism } from "wagmi/chains";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from "react";
import { MAINNET_CHAIN_IDS } from "@/lib/chain-config";

const arc = defineChain({
  id: MAINNET_CHAIN_IDS.arc,
  name: "Arc",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.mainnet.arc.io"] },
  },
  blockExplorers: {
    default: { name: "Arc Explorer", url: "https://explorer.arc.io" },
  },
});

const chains = [arc, mainnet, arbitrum, polygon, base, optimism] as const;

const transports = {
  [arc.id]: http("https://rpc.mainnet.arc.io"),
  [mainnet.id]: http("https://ethereum-rpc.publicnode.com"),
  [arbitrum.id]: http("https://arb1.arbitrum.io/rpc"),
  [polygon.id]: http(),
  [base.id]: http(),
  [optimism.id]: http(),
};

const wagmiConfig = createConfig({
  chains: chains,
  transports: transports,
});

export function WagmiProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiCoreProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    </WagmiCoreProvider>
  );
}
