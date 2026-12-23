"use client";

export function LogoutButton() {
  return (
    <button
      className="text-slate-500 hover:text-slate-900"
      onClick={async () => {
        await fetch("/api/v1/auth/logout", { method: "POST" });
        window.location.href = "/login";
      }}
    >
      Log out
    </button>
  );
}
