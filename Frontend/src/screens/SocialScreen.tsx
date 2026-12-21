import React, { useState } from 'react';
import SquadTab from '../components/SquadTab';
import SocialFeedTab from '../components/SocialFeedTab';
import { Screen, Segmented } from '../ui';

// Social: Following and Discover feeds (SocialFeedTab) and Groups (SquadTab).
// Each tab loads its own data from Supabase and shows demo data when signed out.

interface SocialScreenProps {
  onNavigate: (screen: string) => void;
  initialTab?: number;
}

export default function SocialScreen({ onNavigate, initialTab = 0 }: SocialScreenProps) {
  const [activeTab, setActiveTab] = useState(initialTab);
  // Page title comes first (inside each tab), then this switch, the same order as Trends.
  const tabs = <Segmented items={['Following', 'Discover', 'Groups']} active={activeTab} onSelect={setActiveTab} />;

  return (
    <Screen tab="Social" onSelectTab={onNavigate}>
      {activeTab === 0 && <SocialFeedTab key="following" tab="following" header={tabs} onFindPeople={() => setActiveTab(1)} />}
      {activeTab === 1 && <SocialFeedTab key="discover" tab="discover" header={tabs} />}
      {activeTab === 2 && <SquadTab header={tabs} />}
    </Screen>
  );
}
