-- 0002 · 租户解析函数（DOC-07 §1.2 权威租户解析的受控出口）
--
-- 背景：tenant_members 处于 FORCE ROW LEVEL SECURITY（与 tenants/publish_tasks/
-- outbox_events 一致），而权威租户解析发生在租户上下文建立**之前**——应用角色
-- （yyc3_app，无 app.tenant_id 会话变量）跨租户查 member 必然被 RLS 默认拒绝。
--
-- 解法：SECURITY DEFINER 函数以函数 owner（迁移用超级用户）身份执行，绕过 RLS，
-- 是应用角色获取租户成员关系的**唯一受控出口**；表级 RLS 红线不动。
-- 应用角色仅授予 EXECUTE，无法直接读表。

CREATE OR REPLACE FUNCTION resolve_tenant_id(p_user_id uuid)
RETURNS uuid AS $$
  SELECT tenant_id FROM tenant_members WHERE user_id = p_user_id LIMIT 1;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS resolve_tenant_id(text);
REVOKE ALL ON FUNCTION resolve_tenant_id(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_tenant_id(uuid) TO yyc3_app;
