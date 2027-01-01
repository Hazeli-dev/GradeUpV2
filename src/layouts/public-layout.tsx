import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Mail,
  MapPin,
  Menu,
  Phone,
  X,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { GlobalSearch } from "@/components/shared/global-search";
import { RouteBreadcrumb } from "@/components/shared/breadcrumb";
import { APP_NAME, CONTACT, PUBLIC_NAV } from "@/constants";
import { cn } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import { useAuthSession } from "@/hooks/use-auth-session";

interface PlatformContact {
  email: string;
  phone: string;
  address: string;
}

const DEFAULT_CONTACT: PlatformContact = {
  email: CONTACT.email,
  phone: CONTACT.phone,
  address: CONTACT.address,
};

function Navbar() {
  const loggedIn = useAuthSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 8);
    };

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 isolate w-full border-b transition-all duration-300 motion-reduce:transition-none",
        scrolled || open
          ? "border-emerald-900/[0.08] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-24px_rgba(15,118,110,0.35)] dark:border-white/10 dark:bg-slate-900"
          : "border-transparent bg-[#f7fbf8] dark:bg-slate-950"
      )}
    >

      <div className="container flex h-16 items-center justify-between gap-4 lg:h-[76px]">
        <div className="shrink-0">
          <Logo />
        </div>

        <nav
          className="hidden items-center gap-1 rounded-full border border-emerald-900/[0.08] bg-white p-1 dark:border-white/10 dark:bg-slate-900 lg:flex"
          aria-label="Navigasi utama"
        >
          {PUBLIC_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                cn(
                  "relative rounded-full px-3 py-2 text-sm font-semibold xl:px-3.5 transition-colors duration-300 motion-reduce:transition-none",
                  isActive
                    ? "bg-teal-700 text-white dark:bg-emerald-500 dark:text-slate-950"
                    : "text-slate-600 hover:bg-white/80 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <GlobalSearch variant="public" className="hidden w-64 shrink xl:block 2xl:w-80" />

        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />

          <div className="hidden items-center gap-2 sm:flex">
            <Button
              asChild
              variant="ghost"
              className="rounded-full font-semibold text-slate-700 transition-colors duration-300 hover:bg-emerald-50 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Link to={loggedIn ? "/dashboard" : "/login"}>{loggedIn ? "Dashboard" : "Masuk"}</Link>
            </Button>

            <Button
              asChild
              className="group rounded-full bg-teal-700 px-5 font-bold text-white shadow-lg shadow-teal-700/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-teal-800 hover:shadow-xl motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-500/10 dark:hover:bg-emerald-400"
            >
              <Link to={loggedIn ? "/dashboard" : "/register"}>
                {loggedIn ? "Lanjut Belajar" : "Daftar Gratis"}
                <ArrowRight className="ml-2 h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
              </Link>
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="rounded-full border border-emerald-900/[0.08] bg-white text-slate-700 transition-colors duration-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
            onClick={() => setOpen((previous) => !previous)}
            aria-label={open ? "Tutup menu" : "Buka menu"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
          >
            {open ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-navigation"
          className="animate-fade-up border-t border-emerald-900/[0.08] bg-white dark:border-white/10 dark:bg-slate-900 lg:hidden"
        >
          <div className="container pt-4 xl:hidden">
            <GlobalSearch variant="public" />
          </div>
          <nav
            className="container flex flex-col gap-1 py-4"
            aria-label="Navigasi seluler"
          >
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  cn(
                    "flex items-center rounded-full px-4 py-3 text-sm font-semibold transition-colors duration-300",
                    isActive
                      ? "bg-teal-700 text-white dark:bg-emerald-500 dark:text-slate-950"
                      : "text-slate-600 hover:bg-white/70 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-emerald-200/60 pt-4 dark:border-slate-700/60">
              <Button
                asChild
                variant="outline"
                className="rounded-full border-slate-300 bg-white font-semibold text-slate-700 transition-colors duration-300 hover:border-teal-300 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-100 dark:hover:border-teal-700 dark:hover:bg-slate-800"
              >
                <Link to={loggedIn ? "/dashboard" : "/login"}>{loggedIn ? "Dashboard" : "Masuk"}</Link>
              </Button>

              <Button
                asChild
                className="rounded-full bg-teal-700 font-bold text-white shadow-lg shadow-teal-700/20 transition-colors duration-300 hover:bg-teal-800 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-emerald-500/10 dark:hover:bg-emerald-400"
              >
                <Link to={loggedIn ? "/dashboard" : "/register"}>{loggedIn ? "Lanjut Belajar" : "Daftar Gratis"}</Link>
              </Button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

const footerHeading = "text-slate-950 dark:text-white";

const footerText = "text-slate-600 dark:text-slate-300";

const footerIconBox = "gu-icon-chip h-9 w-9";

function Footer() {
  const loggedIn = useAuthSession();
  const [contact, setContact] =
    useState<PlatformContact>(DEFAULT_CONTACT);

  useEffect(() => {
    let active = true;

    async function fetchContact() {
      const { data, error } = await supabase
        .from("system_settings")
        .select("value")
        .eq("key", "platform_contact")
        .maybeSingle();

      if (error) {
        console.error(
          "Gagal mengambil informasi kontak footer:",
          error
        );
        return;
      }

      if (!active || !data?.value) return;

      const value = data.value as Partial<PlatformContact>;

      setContact({
        email:
          typeof value.email === "string" && value.email.trim()
            ? value.email.trim()
            : DEFAULT_CONTACT.email,
        phone:
          typeof value.phone === "string" && value.phone.trim()
            ? value.phone.trim()
            : DEFAULT_CONTACT.phone,
        address:
          typeof value.address === "string" && value.address.trim()
            ? value.address.trim()
            : DEFAULT_CONTACT.address,
      });
    }

    fetchContact();

    return () => {
      active = false;
    };
  }, []);

  const groups = [
    {
      title: "Platform",
      links: [
        ["Fitur", "/features"],
        ["Materi Belajar", "/courses"],
        ["Paket Ujian", "/exams"],
        ["Harga", "/pricing"],
        ["Buku Latihan Digital", "/buku"],
      ],
    },
    {
      title: "Perusahaan",
      links: [
        ["Tentang Kami", "/about"],
        ["FAQ", "/faq"],
        ["Kontak", "/contact"],
        ["Syarat & Ketentuan", "/syarat-ketentuan"],
        ["Kebijakan Refund", "/kebijakan-refund"],
      ],
    },
    {
      title: "Akun",
      links: loggedIn
        ? [
            ["Dashboard", "/dashboard"],
            ["Lanjut Belajar", "/dashboard"],
            ["Pengaturan", "/dashboard/settings"],
          ]
        : [
            ["Masuk", "/login"],
            ["Daftar Gratis", "/register"],
            ["Lupa Kata Sandi", "/forgot-password"],
          ],
    },
  ];

  const phoneHref = `tel:${contact.phone.replace(/[^\d+]/g, "")}`;

  return (
    <footer className="border-t border-emerald-900/[0.08] bg-[#f4f8f6] transition-colors duration-300 ease-in-out dark:border-white/10 dark:bg-slate-950">

      <div className="container grid gap-10 py-14 md:grid-cols-2 md:py-16 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-2">
          <Logo />

          <p className={`max-w-sm text-sm leading-relaxed ${footerText}`}>
            {APP_NAME} membantu siswa naik kelas lebih cepat lewat materi
            terstruktur, try out realistis, dan statistik belajar yang jelas.
          </p>

          <ul className={`space-y-3 text-sm ${footerText}`}>
            <li className="group flex items-center gap-3">
              <span className={footerIconBox}>
                <Mail className="h-4 w-4" />
              </span>

              <a
                href={`mailto:${contact.email}`}
                className="break-all transition-colors hover:text-teal-700 dark:hover:text-emerald-300"
              >
                {contact.email}
              </a>
            </li>

            <li className="group flex items-center gap-3">
              <span className={footerIconBox}>
                <Phone className="h-4 w-4" />
              </span>

              <a
                href={phoneHref}
                className="transition-colors hover:text-teal-700 dark:hover:text-emerald-300"
              >
                {contact.phone}
              </a>
            </li>

            <li className="group flex items-start gap-3">
              <span className={footerIconBox}>
                <MapPin className="h-4 w-4" />
              </span>

              <span className="pt-1.5 leading-relaxed">
                {contact.address}
              </span>
            </li>
          </ul>
        </div>

        {groups.map((group) => (
          <div key={group.title}>
            <h4
              className={`mb-5 flex items-center gap-2 text-sm font-extrabold tracking-wide ${footerHeading}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {group.title}
            </h4>

            <ul className="space-y-3 text-sm">
              {group.links.map(([label, to]) => (
                <li key={to}>
                  <Link
                    to={to}
                    className={`inline-flex items-center transition-all duration-300 hover:translate-x-0.5 hover:text-teal-700 motion-reduce:transition-none motion-reduce:hover:translate-x-0 dark:hover:text-emerald-300 ${footerText}`}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-emerald-900/[0.08] dark:border-white/10">
        <div
          className={`container flex flex-col items-center justify-between gap-3 py-5 text-center text-xs sm:flex-row sm:text-left ${footerText}`}
        >
          <p>
            © {new Date().getFullYear()} {APP_NAME}. Seluruh hak cipta
            dilindungi.
          </p>

          <p>
            Belajar lebih terarah, raih hasil terbaik bersama {APP_NAME}.
          </p>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />

      <main className="min-w-0 flex-1">
        <div className="container pt-4 empty:hidden sm:pt-5">
          <RouteBreadcrumb />
        </div>
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}

export default PublicLayout;
