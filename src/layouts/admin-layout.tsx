
import { UserMenu } from "@/components/shared/user-menu";
import { AdminNotificationBell } from "@/components/admin/admin-notification-bell";
import { SidebarShell } from "@/layouts/sidebar-shell";
import { ADMIN_NAV } from "@/constants";
import { useStudentProfile } from "@/hooks/use-student-profile";

export function AdminLayout() {
  // Identitas admin yang sedang login (nama, email, avatar dari
  // profilnya sendiri), bukan lagi teks hardcoded. Hook yang
  // sama dipakai topbar siswa; ia hanya membaca profil akun
  // yang sedang login. Selama memuat/gagal, tampil "Admin"
  // tanpa email karangan.
  const { name, email, avatarUrl } = useStudentProfile();

  return (
    <SidebarShell
      nav={ADMIN_NAV}
      compactMenu
      areaLabel="Admin Panel"
      storageKey="gradeup-admin-sidebar"
      showAnnouncements={false}
      logoTo="/admin"
      topbarRight={
        <>
          <AdminNotificationBell />
          <UserMenu
            name={name || "Admin"}
            email={email}
            avatarUrl={avatarUrl}
            settingsTo="/admin/settings"
          />
        </>
      }
    />
  );
}

export default AdminLayout;
