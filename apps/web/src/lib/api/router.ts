import { errorResponse } from "../http";
import { notFound } from "../errors";
import { NextResponse } from "next/server";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type Params = Record<string, string>;
export type ApiHandler = (req: Request, params: Params) => Promise<unknown>;
export type RouteDef = [Method, string, ApiHandler];

interface Compiled {
  method: Method;
  regex: RegExp;
  keys: string[];
  handler: ApiHandler;
}

export function compile(routes: RouteDef[]): Compiled[] {
  return routes.map(([method, pattern, handler]) => {
    const keys: string[] = [];
    const src = pattern
      .split("/")
      .map((seg) => {
        if (seg.startsWith(":")) {
          keys.push(seg.slice(1));
          return "([^/]+)";
        }
        return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("/");
    return { method, regex: new RegExp(`^${src}/?$`), keys, handler };
  });
}

export function match(compiled: Compiled[], method: string, path: string) {
  let pathMatched = false;
  for (const r of compiled) {
    const m = r.regex.exec(path);
    if (!m) continue;
    pathMatched = true;
    if (r.method !== method) continue;
    const params: Params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { route: r, params };
  }
  return { route: null, pathMatched };
}

export async function dispatch(compiled: Compiled[], req: Request, path: string): Promise<Response> {
  try {
    const found = match(compiled, req.method, path);
    if (!found.route) {
      if ("pathMatched" in found && found.pathMatched) {
        return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
      }
      throw notFound("No such API endpoint");
    }
    const result = await found.route.handler(req, found.params);
    if (result instanceof Response) return result;
    return NextResponse.json(result ?? { ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
