"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { inputClass } from "@/components/ui/field";
import { Toast, useToast } from "@/components/ui/toast";
import type { AdminUser } from "@/services/admin";
import { callAction, OFFLINE_MESSAGE } from "@/lib/network";
import { deleteUserAccount, sendUserPasswordReset, setUserAdmin, setUserDisabled, type AdminResult } from "./actions";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const fmt = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "Never");

export function UserList({ users, currentUserId }: { users: AdminUser[]; currentUserId: string }) {
  const [query, setQuery] = useState("");
  const { toast, show, dismiss } = useToast();
  const q = query.trim().toLowerCase();
  const shown = q ? users.filter((u) => `${u.displayName ?? ""} ${u.email ?? ""}`.toLowerCase().includes(q)) : users;

  return (
    <>
      <label htmlFor="user-search" className="sr-only">
        Search users
      </label>
      <input
        id="user-search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or email"
        className={cn(inputClass, "mb-4")}
      />
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No users match “{query}”.</p>
      ) : (
        <ul className="border-t border-line">
          {shown.map((u) => (
            <UserRow
              key={u.id}
              user={u}
              isSelf={u.id === currentUserId}
              onResult={(r) => show({ title: r.ok ? "Done" : "Not done", text: r.message, tone: r.ok ? "accent" : "error" })}
            />
          ))}
        </ul>
      )}
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

function UserRow({ user, isSelf, onResult }: { user: AdminUser; isSelf: boolean; onResult: (r: AdminResult) => void }) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const name = user.displayName || user.email || "Unnamed";

  const act = (fn: () => Promise<AdminResult>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    start(async () => onResult(await callAction(fn, { ok: false, message: OFFLINE_MESSAGE })));
  };

  return (
    <li className={cn("border-b border-line py-3 transition-opacity", pending && "opacity-50")}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold">{name}</span>
            {isSelf && <Badge>You</Badge>}
            {user.isAdmin && <Badge tone="accent">Admin</Badge>}
            {user.disabled && <Badge tone="danger">Disabled</Badge>}
          </span>
          <span className="block truncate text-[13px] text-muted">{user.email}</span>
        </span>
        <span className="shrink-0 text-right text-[13px] text-muted">
          <span className="block font-semibold text-text tabular-nums">{user.workouts}</span>
          workouts
        </span>
      </button>

      {open && (
        <div className="mt-3 rounded-[3px] border border-line bg-bg/40 p-3.5">
          <dl className="mb-3.5 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-3">
            <Info label="Joined" value={fmt(user.createdAt)} />
            <Info label="Last sign-in" value={fmt(user.lastSignInAt)} />
            <Info label="Last workout" value={user.lastWorkoutOn ? fmt(`${user.lastWorkoutOn}T00:00:00Z`) : "Never"} />
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" disabled={pending || !user.email} onClick={() => act(() => sendUserPasswordReset(user.id))} className="min-h-10 px-3.5">
              Send reset email
            </Button>
            {!isSelf && (
              <>
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    act(
                      () => setUserDisabled(user.id, !user.disabled),
                      user.disabled ? undefined : `Disable ${name}? They won't be able to sign in until you enable the account again.`,
                    )
                  }
                  className="min-h-10 px-3.5"
                >
                  {user.disabled ? "Enable account" : "Disable account"}
                </Button>
                <Button
                  variant="ghost"
                  disabled={pending}
                  onClick={() =>
                    act(
                      () => setUserAdmin(user.id, !user.isAdmin),
                      user.isAdmin ? `Remove admin rights from ${name}?` : `Make ${name} an admin? They'll be able to manage every account.`,
                    )
                  }
                  className="min-h-10 px-3.5"
                >
                  {user.isAdmin ? "Remove admin" : "Make admin"}
                </Button>
                <Button
                  variant="danger"
                  disabled={pending}
                  onClick={() => act(() => deleteUserAccount(user.id), `Permanently delete ${name} and all their data? This can't be undone.`)}
                  className="min-h-10 px-3.5"
                >
                  Delete
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone?: "accent" | "danger" }) {
  return (
    <span
      className={cn(
        "rounded-[2px] border px-1.5 py-px font-mono text-[10px] tracking-wide uppercase",
        tone === "accent" ? "border-accent/60 text-accent" : tone === "danger" ? "border-danger/60 text-danger" : "border-line-strong text-muted",
      )}
    >
      {children}
    </span>
  );
}
