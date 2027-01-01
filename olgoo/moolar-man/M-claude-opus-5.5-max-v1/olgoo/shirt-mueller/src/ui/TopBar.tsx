import { useApp } from "../store/app";
import { persistent } from "../store/storage";
import { Icon } from "./Icon";

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="5" fill="#17202E" />
        <path d="M7 9h4c0 4 4 5 6 1h1l7 3c-3 4-2 8 1 11H7z" fill="#FFCB2E" />
      </svg>
      <span className="text-[17px] font-extrabold">الگوکش پیراهن مولر</span>
    </span>
  );
}

export function TopBar() {
  const { user, logout } = useApp();
  return (
    <header className="bg-paper">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <a href="#/" className="rounded-md" aria-label="الگوکش پیراهن مولر، فهرست الگوها"><Logo /></a>
        <nav className="flex items-center gap-1">
          <a href="#/account" className="btn btn-quiet px-3"><Icon name="user" /><span className="max-w-28 truncate">{user?.name}</span></a>
          <button type="button" className="btn btn-quiet px-3" onClick={logout}>خروج</button>
        </nav>
      </div>
      <div className="tape h-3" />
      {!persistent && (
        <p className="bg-warn-bg px-4 py-2 text-center text-warn">این مرورگر اجازهٔ ذخیره نمی‌دهد. با بستن صفحه الگوها پاک می‌شوند؛ از صفحهٔ حساب فایل پشتیبان بگیر.</p>
      )}
    </header>
  );
}
