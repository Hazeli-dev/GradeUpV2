
import { UserMenu } from "@/components/shared/user-menu";
import { GradeUpChatWidget } from "@/components/shared/gradeup-chat-widget";
import { FloatingPromo } from "@/components/student/floating-promo";
import { MaintenanceBanner } from "@/components/student/maintenance-banner";
import { First100PromoBanner } from "@/components/student/first100-promo-banner";
import { PremiumExpiryBanner } from "@/components/student/premium-expiry-banner";
import { EducationOnboardingBanner } from "@/components/student/education-onboarding-banner";
import { WelcomeTour } from "@/components/student/welcome-tour";
import { SidebarShell } from "@/layouts/sidebar-shell";
import { STUDENT_NAV, UPGRADE_NAV } from "@/constants";
import { useUpgradeModal } from "@/hooks/use-upgrade-modal";
import { useStudentMembership } from "@/hooks/use-student-membership";
import { useStudentProfile } from "@/hooks/use-student-profile";

export function StudentLayout() {
  const { openUpgrade } = useUpgradeModal();
  const { isPremium, isLoading } = useStudentMembership();
  const studentProfile = useStudentProfile();

  const isFree = !isLoading && isPremium === false;

  return (
    <>
      <SidebarShell
        isPremium={isPremium}
        nav={STUDENT_NAV}
        storageKey="gradeup-student-sidebar"
        showGlobalSearch
        reserveFabSpace
        actionItem={{ ...UPGRADE_NAV, onClick: openUpgrade }}
        topBanner={
          <>
            <MaintenanceBanner />
            <First100PromoBanner />
            <PremiumExpiryBanner />
            <EducationOnboardingBanner />
          </>
        }
        topbarRight={
          <UserMenu
            name={studentProfile.name}
            email={studentProfile.email}
            avatarUrl={studentProfile.avatarUrl}
            settingsTo="/dashboard/settings"
          />
        }
      />

      <FloatingPromo
        isFree={isFree}
        onUpgradeClick={openUpgrade}
      />

      <WelcomeTour />

      <GradeUpChatWidget />
    </>
  );
}
