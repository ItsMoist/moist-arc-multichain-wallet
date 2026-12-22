import assert from "node:assert/strict";
import {
  isAllowedSignupEmail,
  isAllowedSignupHost,
} from "../lib/auth/signup-domain.ts";

assert.equal(isAllowedSignupEmail("you@moistly.xyz"), true);
assert.equal(isAllowedSignupEmail("You@Mail.Moistly.XYZ"), true);
assert.equal(isAllowedSignupEmail(" you@moistly.xyz "), true);
assert.equal(isAllowedSignupEmail("you@example.com"), false);
assert.equal(isAllowedSignupEmail("you@moistly.xyz.evil.com"), false);
assert.equal(isAllowedSignupEmail("you@notmoistly.xyz"), false);
assert.equal(isAllowedSignupEmail("moistly.xyz"), false);
assert.equal(isAllowedSignupEmail("you@"), false);

assert.equal(isAllowedSignupHost("moistly.xyz"), true);
assert.equal(isAllowedSignupHost("www.moistly.xyz:443"), true);
assert.equal(isAllowedSignupHost("wallet.moistly.xyz"), true);
assert.equal(isAllowedSignupHost("localhost:3000"), true);
assert.equal(isAllowedSignupHost("127.0.0.1:3000"), true);
assert.equal(isAllowedSignupHost("[::1]:3000"), true);
assert.equal(isAllowedSignupHost("example.com"), false);
assert.equal(isAllowedSignupHost("moistly.xyz.evil.com"), false);
assert.equal(isAllowedSignupHost(null), false);

console.log("signup domain checks passed");
