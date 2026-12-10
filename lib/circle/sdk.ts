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

import {
  Blockchain,
  initiateDeveloperControlledWalletsClient,
} from "@circle-fin/developer-controlled-wallets";

/**
 * Circle Developer Controlled Wallets mainnet ids for the app's EVM chains:
 * Arc (`Blockchain.Arc`), Ethereum (`Blockchain.Eth`), Arbitrum (`Blockchain.Arb`),
 * and Base (`Blockchain.Base`, chain id 8453).
 */
export const CIRCLE_EVM_MAINNET_BLOCKCHAINS: Blockchain[] = [
  Blockchain.Arc,
  Blockchain.Eth,
  Blockchain.Arb,
  Blockchain.Base,
];

// Initialize Circle client
export const circleDeveloperSdk = initiateDeveloperControlledWalletsClient({
  apiKey: process.env.CIRCLE_API_KEY,
  entitySecret: process.env.CIRCLE_ENTITY_SECRET,
});