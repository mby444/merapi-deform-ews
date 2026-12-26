"use client";

import { useSyncExternalStore } from "react";

const ROLE_LABELS = {
  ANALIS_BPPTKG: "Analis BPPTKG",
  ADMIN_LAB_SE: "Admin Lab SE",
  PENELITI: "Peneliti",
} as const;
export type Role = keyof typeof ROLE_LABELS;

interface ActorState {
  role: Role;
  name: string;
}

const KEY = "merapideform-actor";
const DEFAULT: ActorState = { role: "ANALIS_BPPTKG", name: "" };
let cache: { raw: string | null; value: ActorState } = { raw: null, value: DEFAULT };

function read(): ActorState {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    let value = DEFAULT;
    try {
      const parsed = JSON.parse(raw ?? "") as Partial<ActorState>;
      value = { role: parsed.role && parsed.role in ROLE_LABELS ? parsed.role : DEFAULT.role, name: parsed.name ?? "" };
    } catch {
      // nilai lama atau rusak
    }
    cache = { raw, value };
  }
  return cache.value;
}

const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useActor() {
  const actor = useSyncExternalStore(subscribe, read, () => DEFAULT);
  const save = (next: ActorState) => {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    listeners.forEach((listener) => listener());
  };
  const headers = { "x-actor-role": actor.role, "x-actor-name": encodeURIComponent(actor.name) };
  return { ...actor, roleLabel: ROLE_LABELS[actor.role], save, headers };
}

export function RoleSwitcher() {
  const { role, name, save } = useActor();
  return (
    <div className="flex items-center gap-2 text-sm">
      <label className="flex items-center gap-1">
        <span className="text-slate-500">Peran</span>
        <select
          className="rounded border border-slate-300 bg-white px-2 py-1"
          value={role}
          onChange={(e) => save({ role: e.target.value as Role, name })}
        >
          {Object.entries(ROLE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <input
        className="w-36 rounded border border-slate-300 bg-white px-2 py-1"
        placeholder="Nama Anda"
        aria-label="Nama pengguna"
        value={name}
        maxLength={120}
        onChange={(e) => save({ role, name: e.target.value })}
      />
    </div>
  );
}
