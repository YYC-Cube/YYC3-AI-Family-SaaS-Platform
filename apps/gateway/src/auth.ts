import { jwtVerify } from "jose";
import { TenantContextError, type SignedContext } from "@yyc3/tenant-context";

export interface VerifiedToken {
  userId: string;
  roles: string[];
}

export async function verifyBearer(authorization: string | undefined, secret: string): Promise<VerifiedToken> {
  if (!authorization?.startsWith("Bearer ")) {
    throw new TenantContextError("缺少 Bearer 令牌", "missing");
  }
  const token = authorization.slice("Bearer ".length);
  const key = new TextEncoder().encode(secret);

  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(token, key, { algorithms: ["HS256"] }));
  } catch {
    // 过期/签名错误/格式错误一律视为凭证无效 → 401，不得冒泡成 500
    throw new TenantContextError("令牌无效或已过期", "invalid");
  }
  const userId = String(payload.sub ?? "");
  if (!userId) throw new TenantContextError("令牌缺少 sub", "invalid");
  const roles = Array.isArray(payload.roles) ? payload.roles.map(String) : [];
  return { userId, roles };
}

export function composeTenantHeaders(signed: SignedContext): Record<string, string> {
  return { "x-tenant-context": signed.payload, "x-tenant-signature": signed.signature };
}
