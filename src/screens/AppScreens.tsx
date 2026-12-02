import { Route, Routes } from "react-router-dom";
import { ProfileScreen } from "./profile/ProfileScreen";
import { ProfilePersonalInfoScreen } from "./profile/ProfilePersonalInfoScreen";
import { ProfileSecurityScreen } from "./profile/ProfileSecurityScreen";
import { ProfilePreferencesScreen } from "./profile/ProfilePreferencesScreen";
import { ProfileOverviewScreen } from "./profile/ProfileOverviewScreen";
import { ProfileMerchantsScreen } from "./profile/ProfileMerchantsScreen";
import { ProfileHelpCenterScreen } from "./profile/ProfileHelpCenterScreen";

export { ActivityScreen } from "./ActivityScreen";
export { EventsScreen } from "./EventsScreen";
export { InsightsScreen } from "./InsightsScreen";
export { PurchasesScreen } from "./PurchasesScreen";
export { WorkScreen } from "./WorkScreen";
export { ProfileScreen };

export function ProfileRoutes() {
  return (
    <Routes>
      <Route index element={<ProfileScreen />} />
      <Route path="personal" element={<ProfilePersonalInfoScreen />} />
      <Route path="security" element={<ProfileSecurityScreen />} />
      <Route path="preferences" element={<ProfilePreferencesScreen />} />
      <Route path="overview" element={<ProfileOverviewScreen />} />
      <Route path="merchants" element={<ProfileMerchantsScreen />} />
      <Route path="help" element={<ProfileHelpCenterScreen />} />
    </Routes>
  );
}
