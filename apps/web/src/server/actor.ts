export const ROLES = ["ADMIN_LAB_SE", "ANALIS_BPPTKG", "PENELITI"] as const;
export type Role = (typeof ROLES)[number];

export interface Actor {
  readonly name: string;
  readonly role: Role;
}

/** Tanpa login: pelaku diambil dari pemilih peran di peramban, hanya untuk jejak audit. */
export function actorFrom(request: Request, fallback: Role): Actor {
  const header = request.headers.get("x-actor-role") ?? "";
  const role = (ROLES as readonly string[]).includes(header) ? (header as Role) : fallback;
  const raw = request.headers.get("x-actor-name") ?? "";
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {
    // nama tidak ter-encode
  }
  return { name: name.trim().slice(0, 120) || role, role };
}
