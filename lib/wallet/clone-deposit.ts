/**
 * SPDX-License-Identifier: Apache-2.0
 *
 * Deposit USDC from a clone wallet into the Gateway Wallet on Arc Testnet.
 */

import {
  createPublicClient,
  createWalletClient,
  erc20Abi,
  http,
  parseUnits,
  type Chain,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { CloneWallet } from "@/lib/wallet/clone-wallet";

export const GATEWAY_WALLET_ADDRESS =
  "0x0077777d7EBA4688BDeF3E311b846F25870A19B9" as const;

export const ARC_USDC_ADDRESS =
  "0x3600000000000000000000000000000000000000" as const;

const arcTestnet = {
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USD Coin", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.arc.io"] },
  },
  blockExplorers: {
    default: { name: "Explorer", url: "https://explorer.testnet.arc.io" },
  },
  testnet: true,
} as const satisfies Chain;

const gatewayDepositAbi = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "token", type: "address" },
      { name: "value", type: "uint256" },
    ],
    outputs: [],
  },
] as const;

export async function depositUsdcFromCloneWallet(
  wallet: CloneWallet,
  amountUsdc: string
): Promise<`0x${string}`> {
  const account = privateKeyToAccount(wallet.privateKey);
  const amount = parseUnits(amountUsdc, 6);
  if (amount <= BigInt(0)) {
    throw new Error("Amount must be greater than 0");
  }

  const transport = http(arcTestnet.rpcUrls.default.http[0]);
  const publicClient = createPublicClient({ chain: arcTestnet, transport });
  const walletClient = createWalletClient({
    account,
    chain: arcTestnet,
    transport,
  });

  const approveHash = await walletClient.writeContract({
    address: ARC_USDC_ADDRESS,
    abi: erc20Abi,
    functionName: "approve",
    args: [GATEWAY_WALLET_ADDRESS, amount],
  });
  await publicClient.waitForTransactionReceipt({ hash: approveHash });

  const depositHash = await walletClient.writeContract({
    address: GATEWAY_WALLET_ADDRESS,
    abi: gatewayDepositAbi,
    functionName: "deposit",
    args: [ARC_USDC_ADDRESS, amount],
  });
  await publicClient.waitForTransactionReceipt({ hash: depositHash });
  return depositHash;
}
