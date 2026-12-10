/**
 * LayerZero V2 mainnet deployments for this app.
 *
 * Facts are the version 2, stage "mainnet" rows from
 * https://metadata.layerzero-api.com/v1/metadata (fetched 2026-12-10).
 * Endpoint id names match @layerzerolabs/lz-definitions 4.0.23.
 * Rise is also documented at
 * https://docs.layerzero.network/v2/deployments/chains/rise and
 * https://docs.risechain.com/docs/builders/mainnet-layerzero.
 *
 * V1 endpoint ids and testnet endpoint ids are not registered.
 * This module does not deploy, wire, or send.
 */

export const LAYERZERO_METADATA_URL =
  "https://metadata.layerzero-api.com/v1/metadata" as const;

export const LAYERZERO_V2_MAINNET = {
  rise: {
    chainKey: "rise",
    chainName: "rise",
    nativeChainId: 4153,
    eidName: "RISE_V2_MAINNET",
    eid: 30401,
    endpointV2: "0x6F475642a6e85809B1c36Fa62763669b1b48DD5B",
    rpc: "https://rpc.risechain.com",
  },
  ethereum: {
    chainKey: "ethereum",
    chainName: "ethereum",
    nativeChainId: 1,
    eidName: "ETHEREUM_V2_MAINNET",
    eid: 30101,
    endpointV2: "0x1a44076050125825900e736c501f859c50fE728c",
    rpc: "https://ethereum-rpc.publicnode.com",
  },
  arbitrum: {
    chainKey: "arbitrum",
    chainName: "arbitrum",
    nativeChainId: 42161,
    eidName: "ARBITRUM_V2_MAINNET",
    eid: 30110,
    endpointV2: "0x1a44076050125825900e736c501f859c50fE728c",
    rpc: "https://arb1.arbitrum.io/rpc",
  },
  base: {
    chainKey: "base",
    chainName: "base",
    nativeChainId: 8453,
    eidName: "BASE_V2_MAINNET",
    eid: 30184,
    endpointV2: "0x1a44076050125825900e736c501f859c50fE728c",
    rpc: "https://mainnet.base.org",
  },
  arc: {
    chainKey: "arc",
    chainName: "arc",
    nativeChainId: 5042,
    eidName: "ARC_V2_MAINNET",
    eid: 30417,
    endpointV2: "0x6F475642a6e85809B1c36Fa62763669b1b48DD5B",
    rpc: "https://rpc.mainnet.arc.io",
  },
} as const;

export type LayerZeroV2ChainKey = keyof typeof LAYERZERO_V2_MAINNET;

export type LayerZeroV2Deployment =
  (typeof LAYERZERO_V2_MAINNET)[LayerZeroV2ChainKey];

export const LAYERZERO_V2_DEPLOYMENTS = [
  LAYERZERO_V2_MAINNET.rise,
  LAYERZERO_V2_MAINNET.ethereum,
  LAYERZERO_V2_MAINNET.arbitrum,
  LAYERZERO_V2_MAINNET.base,
  LAYERZERO_V2_MAINNET.arc,
] as const;

/**
 * One tuple per unordered pair. LayerZero simple config treats each
 * pathway as bidirectional, so the reverse pair is not repeated.
 * These are declarations only: no DVN, library, gas, or send fields.
 */
export const LAYERZERO_V2_PATHWAYS = [
  ["rise", "ethereum"],
  ["rise", "arbitrum"],
  ["rise", "base"],
  ["rise", "arc"],
  ["ethereum", "arbitrum"],
  ["ethereum", "base"],
  ["ethereum", "arc"],
  ["arbitrum", "base"],
  ["arbitrum", "arc"],
  ["base", "arc"],
] as const satisfies ReadonlyArray<
  readonly [LayerZeroV2ChainKey, LayerZeroV2ChainKey]
>;

const MAINNET_V2_EID_MIN = 30_000;
const MAINNET_V2_EID_MAX = 40_000;

for (const deployment of LAYERZERO_V2_DEPLOYMENTS) {
  if (
    deployment.eid < MAINNET_V2_EID_MIN ||
    deployment.eid >= MAINNET_V2_EID_MAX
  ) {
    throw new Error(
      `LayerZero config only registers V2 mainnet endpoint ids (${deployment.chainKey})`
    );
  }
}

export function getLayerZeroV2Deployment(
  chainKey: LayerZeroV2ChainKey
): LayerZeroV2Deployment {
  return LAYERZERO_V2_MAINNET[chainKey];
}
