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

/** Public domain that may create wallet accounts. */
export const SIGNUP_DOMAIN = "moistly.xyz";

export const SIGNUP_DOMAIN_ERROR = `Sign up is limited to @${SIGNUP_DOMAIN} addresses.`;

export const SIGNUP_HOST_ERROR = `Sign up is only available on ${SIGNUP_DOMAIN}.`;

function hostnameFromHostHeader(hostHeader: string): string {
  const host = hostHeader.trim().toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[")) {
    const end = host.indexOf("]");
    return end === -1 ? host : host.slice(1, end);
  }
  const colon = host.lastIndexOf(":");
  if (colon !== -1 && host.indexOf(":") === colon) {
    return host.slice(0, colon);
  }
  return host;
}

function isLocalSignupHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

/** Emails on moistly.xyz and its subdomains may register. */
export function isAllowedSignupEmail(email: string): boolean {
  const value = email.trim().toLowerCase();
  const match = /^[^@\s]+@([^@\s]+)$/.exec(value);
  if (!match) return false;
  const domain = match[1].replace(/\.$/, "");
  return domain === SIGNUP_DOMAIN || domain.endsWith(`.${SIGNUP_DOMAIN}`);
}

/**
 * The signup page is served on moistly.xyz, its subdomains, and local hosts
 * used while the app is developed or checked before DNS points at the machine.
 */
export function isAllowedSignupHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  const hostname = hostnameFromHostHeader(hostHeader);
  if (!hostname) return false;
  if (isLocalSignupHost(hostname)) return true;
  return (
    hostname === SIGNUP_DOMAIN ||
    hostname === `www.${SIGNUP_DOMAIN}` ||
    hostname.endsWith(`.${SIGNUP_DOMAIN}`)
  );
}
