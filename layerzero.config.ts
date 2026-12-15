import {
  getLayerZeroV2Deployment,
  LAYERZERO_V2_DEPLOYMENTS,
  LAYERZERO_V2_PATHWAYS,
  type LayerZeroV2Deployment,
} from "./lib/layerzero";

/**
 * Deployment point for a LayerZero V2 endpoint.
 * `endpointV2` is the protocol endpoint, not an OApp address.
 */
function endpointPoint(deployment: LayerZeroV2Deployment) {
  return {
    eid: deployment.eid,
    eidName: deployment.eidName,
    chainKey: deployment.chainKey,
    nativeChainId: deployment.nativeChainId,
    endpointV2: deployment.endpointV2,
    rpc: deployment.rpc,
  };
}

/**
 * LayerZero V2 config in the `{ contracts, connections }` shape.
 * Connections are pathway declarations only. This function does not
 * deploy, wire, or send, and it does not call `generateConnectionsConfig`.
 */
export default async function layerzeroConfig() {
  return {
    contracts: LAYERZERO_V2_DEPLOYMENTS.map((deployment) => ({
      contract: endpointPoint(deployment),
    })),
    connections: LAYERZERO_V2_PATHWAYS.map(([fromKey, toKey]) => ({
      from: endpointPoint(getLayerZeroV2Deployment(fromKey)),
      to: endpointPoint(getLayerZeroV2Deployment(toKey)),
      bidirectional: true as const,
    })),
  };
}
