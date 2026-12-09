export * from "./metrics";
export * from "./trace";

export interface LogFields {
  trace_id: string;
  tenant_id?: string;
  task_id?: string;
  publish_id?: string;
  route_id?: string;
}

export function log(level: "info" | "warn" | "error", message: string, fields: LogFields & Record<string, unknown>) {
  const line = { ts: new Date().toISOString(), level, message, ...fields };
  const text = JSON.stringify(line);
  if (level === "error") console.error(text);
  else if (level === "warn") console.warn(text);
  else console.log(text);
}
