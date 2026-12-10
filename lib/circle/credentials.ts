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

const CIRCLE_ENV_VARS = ["CIRCLE_API_KEY", "CIRCLE_ENTITY_SECRET"] as const;

type CircleEnvVar = (typeof CIRCLE_ENV_VARS)[number];

const PLACEHOLDERS: Record<CircleEnvVar, readonly string[]> = {
  CIRCLE_API_KEY: ["your-circle-api-key", "your-api-key", "<api-key>"],
  CIRCLE_ENTITY_SECRET: ["your-circle-entity-secret", "your-entity-secret"],
};

export type CircleCredentialProblem = "missing" | "placeholder";

export type CircleCredentialIssue = {
  name: CircleEnvVar;
  problem: CircleCredentialProblem;
};

export type CircleClientErrorBody = {
  error: string;
  circleStatus?: number;
  circleCode?: number | string;
};

function readEnv(name: CircleEnvVar): string {
  return process.env[name]?.trim() ?? "";
}

export function circleCredentialIssues(): CircleCredentialIssue[] {
  const issues: CircleCredentialIssue[] = [];

  for (const name of CIRCLE_ENV_VARS) {
    const value = readEnv(name);
    if (!value) {
      issues.push({ name, problem: "missing" });
      continue;
    }

    const isPlaceholder = PLACEHOLDERS[name].some(
      (placeholder) => placeholder.toLowerCase() === value.toLowerCase(),
    );
    if (isPlaceholder) {
      issues.push({ name, problem: "placeholder" });
    }
  }

  return issues;
}

export function circleCredentialErrorMessage(
  issues: CircleCredentialIssue[] = circleCredentialIssues(),
): string | null {
  if (issues.length === 0) return null;

  const missing = issues
    .filter((issue) => issue.problem === "missing")
    .map((issue) => issue.name);
  const placeholders = issues
    .filter((issue) => issue.problem === "placeholder")
    .map((issue) => issue.name);
  const details: string[] = [];

  if (missing.length > 0) {
    details.push(`Missing ${missing.join(" and ")}.`);
  }
  if (placeholders.length > 0) {
    const verb = placeholders.length === 1 ? "is" : "are";
    const noun = placeholders.length === 1 ? "placeholder" : "placeholders";
    details.push(
      `${placeholders.join(" and ")} ${verb} still the .env.example ${noun}.`,
    );
  }

  return `Circle credentials are not configured. ${details.join(" ")} Set real CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET before creating a wallet.`;
}

export function redactCircleSecrets(text: string): string {
  let redacted = text;

  for (const name of CIRCLE_ENV_VARS) {
    const value = readEnv(name);
    if (value.length >= 8) {
      redacted = redacted.split(value).join("[redacted]");
    }
  }

  return redacted
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [redacted]")
    .replace(/\s+/g, " ")
    .trim();
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === "object") {
    return value as Record<string, unknown>;
  }
  return null;
}

function httpStatus(...candidates: unknown[]): number | undefined {
  for (const candidate of candidates) {
    if (
      typeof candidate === "number" &&
      Number.isInteger(candidate) &&
      candidate >= 400 &&
      candidate <= 599
    ) {
      return candidate;
    }
  }
  return undefined;
}

function circleCode(...candidates: unknown[]): number | string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === "number" && Number.isFinite(candidate) && candidate !== -1) {
      return candidate;
    }
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (trimmed && trimmed.length <= 64 && !trimmed.includes(" ")) {
        return trimmed;
      }
    }
  }
  return undefined;
}

function stringField(
  record: Record<string, unknown> | null,
  key: string,
): string | undefined {
  const value = record?.[key];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed || undefined;
}

export function isCircleHttpError(error: unknown): boolean {
  const record = asRecord(error);
  if (!record) return false;
  if (typeof record.status === "number") return true;
  const response = asRecord(record.response);
  if (typeof response?.status === "number") return true;
  return typeof record.url === "string" && record.url.includes("circle.com");
}

export function formatCircleClientError(error: unknown): CircleClientErrorBody {
  const record = asRecord(error);
  const response = asRecord(record?.response);
  const data = asRecord(response?.data);
  const http = httpStatus(record?.status, response?.status);
  const code = circleCode(data?.code, record?.code);
  const rawMessage =
    stringField(data, "message") ??
    stringField(data, "error") ??
    (error instanceof Error ? error.message : undefined) ??
    stringField(record, "message") ??
    "Circle request failed";
  const safeMessage = redactCircleSecrets(rawMessage).slice(0, 300);
  const statusLabel = http ? `HTTP ${http}` : "HTTP error";
  const codeLabel =
    code !== undefined && String(code) !== String(http) ? `, code ${code}` : "";

  return {
    error: `Circle API error (${statusLabel}${codeLabel}): ${safeMessage}`,
    ...(http ? { circleStatus: http } : {}),
    ...(code !== undefined ? { circleCode: code } : {}),
  };
}
