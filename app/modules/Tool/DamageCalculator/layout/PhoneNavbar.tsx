import { useRef, useState } from "react";
import { Link } from "react-router";
import { styled } from "styled-components";
import { SearchComp } from "~/modules/TopNav/TopNavbar";
import UserOrLogin from "~/modules/TopNav/UserOrLogin";
import { pages } from "~/routes";
import { useUserInfoStore } from "~/stores/userInfoStore";

const Bar = styled.nav`
  background: var(--black-gray);
  font-size: 15px;
  font-weight: bold;
  & > header {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 12px;
    height: 54px;
  }
  h1 {
    flex: 1;
  }
  header > button {
    min-width: 40px;
    width: auto;
    padding: 0 12px;
    height: 34px;
  }
  header > button:last-child {
    height: 44px;
    font-size: 20px;
    padding: 0;
  }
  & > div {
    padding: 0 12px 12px;
  }
  a[aria-current] {
    color: var(--ak-blue);
  }
`;

export default function PhoneNavbar() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const level = useUserInfoStore((s) => s.userInfo?.level ?? 0);
  return (
    <Bar
      onKeyDown={(event) => {
        if (open && event.key === "Escape" && !event.defaultPrevented) {
          setOpen(false);
          menu.current?.focus();
        }
      }}
    >
      <header>
        <Link to="/">
          <img src="/images/logo/logo-text.png" alt="影语集" width="64" />
        </Link>
        <h1>伤害计算</h1>
        <UserOrLogin />
        <button type="button" aria-label="菜单" ref={menu} aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "×" : "☰"}
        </button>
      </header>
      {open && (
        <div>
          <SearchComp className="flex" />
          <div className="grid grid-cols-3 text-center text-sm">
            {pages
              .filter((page) => level >= (page.minLevel ?? 0))
              .map((page) => (
                <Link
                  key={page.pathname}
                  to={page.pathname}
                  aria-current={page.pathname === "/tool" ? "page" : undefined}
                  className="py-3"
                  onClick={() => setOpen(false)}
                >
                  {page.subtitle}
                </Link>
              ))}
          </div>
        </div>
      )}
    </Bar>
  );
}
