-- Copyright 2026 Circle Internet Group, Inc.  All rights reserved.
--
-- Licensed under the Apache License, Version 2.0 (the "License");
-- you may not use this file except in compliance with the License.
-- You may obtain a copy of the License at
--
--     http://www.apache.org/licenses/LICENSE-2.0
--
-- Unless required by applicable law or agreed to in writing, software
-- distributed under the License is distributed on an "AS IS" BASIS,
-- WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
-- See the License for the specific language governing permissions and
-- limitations under the License.
--
-- SPDX-License-Identifier: Apache-2.0

-- Reject new accounts unless the email is on moistly.xyz or a subdomain.
-- Supabase Auth calls this before a user row is created, including signups
-- that skip the app form and call the Auth API directly.

create or replace function public.hook_restrict_signup_by_email_domain(event jsonb)
returns jsonb
language plpgsql
stable
as $$
declare
  email text;
  domain text;
begin
  email := lower(btrim(coalesce(event->'user'->>'email', '')));

  if email !~ '^[^@[:space:]]+@[^@[:space:]]+$' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Sign up is limited to @moistly.xyz addresses.',
        'http_code', 403
      )
    );
  end if;

  domain := split_part(email, '@', 2);
  if domain = 'moistly.xyz' or right(domain, length('.moistly.xyz')) = '.moistly.xyz' then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'message', 'Sign up is limited to @moistly.xyz addresses.',
      'http_code', 403
    )
  );
end;
$$;

revoke all on function public.hook_restrict_signup_by_email_domain(jsonb) from public, anon, authenticated;
grant execute on function public.hook_restrict_signup_by_email_domain(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
