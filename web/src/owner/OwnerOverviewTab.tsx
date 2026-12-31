import React from 'react';
import { OwnerReportsTab, type ReportPeriod } from './OwnerReportsTab';

interface Props {
  period: ReportPeriod;
  branchFilter: string;
}

export const OwnerOverviewTab: React.FC<Props> = ({ period, branchFilter }) => {
  return <OwnerReportsTab period={period} branchFilter={branchFilter} section="overview" />;
};
