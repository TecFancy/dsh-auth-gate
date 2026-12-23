import type { FakeRes, SetupHarness } from "./bootstrap-harness.js";
import { fakeReq, makeRes } from "./bootstrap-harness.js";
import { makeSetupHandlers } from "../src/host/features/bootstrap/api/setup-endpoint.js";

export const TRUSTED = { "sec-fetch-site": "same-origin" };

export interface SetupGetOptions {
  cookie?: string;
  url?: string;
  acceptLanguage?: string;
}

export async function getSetupPage(
  harness: SetupHarness,
  options: SetupGetOptions = {},
): Promise<FakeRes> {
  const res = makeRes();
  const req = fakeReq({
    url: options.url ?? "/auth/setup",
    ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
  });
  if (options.acceptLanguage !== undefined) {
    req.headers["accept-language"] = options.acceptLanguage;
  }
  await makeSetupHandlers(harness.deps).get(req, res.res);
  return res;
}

export interface SetupPostOptions extends SetupGetOptions {
  body?: string;
  headers?: Record<string, string>;
}

export async function postSetupForm(
  harness: SetupHarness,
  options: SetupPostOptions = {},
): Promise<FakeRes> {
  const res = makeRes();
  const headers: Record<string, string> = { ...(options.headers ?? TRUSTED) };
  if (options.acceptLanguage !== undefined) headers["accept-language"] = options.acceptLanguage;
  const req = fakeReq({
    method: "POST",
    url: options.url ?? "/auth/setup",
    ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
    headers,
    contentType: "application/x-www-form-urlencoded",
    ...(options.body === undefined ? {} : { body: options.body }),
  });
  await makeSetupHandlers(harness.deps).post(req, res.res);
  return res;
}

export function form(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString();
}
