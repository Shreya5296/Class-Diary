import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Package, PackageInput } from './packageTypes';
import { fetchPackages, createPackage } from './packageApi';
import { useOptionalAppData } from '../../context/AppDataContext';
import { fetchClasses } from '../classes/classApi';
import { ClassSession } from '../classes/classTypes';
import { getCreditBookingSummary } from './creditBookingSummary';
import { computePackageBalanceSummary } from './studentClassBalance';
import { PackageBalance } from './PackageBalance';
import { PackageForm } from './PackageForm';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { formatClassCount } from '../../lib/textFormat';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { Button } from '../../components/buttons/Button';
import { StudentsTableSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState } from '../../components/feedback/EmptyState';
import { getPackagePlanDetails } from './packagePlanCalculations';
import { computePackageRowStatuses, resolvePackageDisplayStatus } from './packageDisplayStatus';
import { PackageDatesInlineForm } from './PackageDatesInlineForm';
import formCss from '../students/studentForms.module.css';

export { resolvePackageDisplayStatus };

interface PackageListProps {
  studentId: string; studentStatus?: string; onRenew?: () => void;
  sharedData?: { packages: Package[]; classes: ClassSession[]; loading: boolean; onRefresh?: () => Promise<void> };
}

export const PackageList: React.FC<PackageListProps> = ({ studentId, studentStatus, onRenew, sharedData }) => {
  const { token } = useAuth();
  const appData = useOptionalAppData();
  const [localPackages, setLocalPackages] = useState<Package[]>([]);
  const [localSessions, setLocalSessions] = useState<ClassSession[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const packages = sharedData ? sharedData.packages : localPackages;
  const sessions = sharedData ? sharedData.classes : localSessions;
  const loading = sharedData ? sharedData.loading : localLoading;

  const balance = useMemo(
    () => computePackageBalanceSummary(packages, sessions, studentId),
    [packages, sessions, studentId]
  );

  const loadData = async () => {
    if (sharedData) return;
    setLocalLoading(true);
    try {
      const [pkgs, cls] = await Promise.all([fetchPackages(studentId, token), fetchClasses(studentId, token).catch(() => [])]);
      setLocalPackages(pkgs); setLocalSessions(cls);
    } finally { setLocalLoading(false); }
  };
  useEffect(() => { loadData(); }, [studentId, token, Boolean(sharedData)]);
  const handleCreate = async (input: PackageInput) => {
    setFormLoading(true);
    try {
      const created = await createPackage(input, token); setIsAdding(false);
      if (appData?.dashboardData && created?.package_id) {
        appData.updateDashboardCache((prev) => {
          if (!prev) return prev;
          const prevPkgs = prev.packages || [];
          const exists = prevPkgs.some((p) => p.package_id === created.package_id);
          return { ...prev, packages: exists ? prevPkgs.map((p) => (p.package_id === created.package_id ? created : p)) : [...prevPkgs, created] };
        });
      } else await (sharedData?.onRefresh ? sharedData.onRefresh() : loadData());
    } finally { setFormLoading(false); }
  };

  const { orderedPackages, statusByIndex } = useMemo(
    () => computePackageRowStatuses(packages, sessions, studentId, studentStatus),
    [packages, sessions, studentId, studentStatus]
  );
  const indexByPkg = useMemo(() => new Map(orderedPackages.map((p, i) => [p, i])), [orderedPackages]);
  const columns: Column<Package>[] = [
    { key: 'package_name', header: 'Package Name', width: '18%', render: (p) => <span className={formCss.pkgBold}>{p.package_name || p.plan_name || p.plan_type || '—'}</span> },
    {
      key: 'total_classes',
      header: 'Classes',
      headerTitle: 'Total Classes in Plan',
      width: '12%',
      render: (p) => {
        const d = getPackagePlanDetails(p, undefined, sessions);
        return <span className={formCss.pkgTabular}>{formatClassCount(d.totalClasses)}</span>;
      },
    },
    {
      key: 'per_class',
      header: 'Rate per class',
      width: '15%',
      render: (p) => {
        const d = getPackagePlanDetails(p, undefined, sessions);
        return <span className={formCss.pkgTabularBold}>{d.ratePerClass > 0 ? formatRateAmount(d.ratePerClass, true, p.currency) : '—'}</span>;
      },
    },
    { key: 'price', header: 'Package Price', width: '12%', render: (p) => <span className={formCss.pkgTabularBold}>{formatCurrency(Number((p.package_price !== undefined && p.package_price !== null && (p.package_price as unknown) !== '' ? p.package_price : p.price) ?? 0), true, p.currency)}</span> },
    { key: 'start_date', header: 'Start Date', width: '12%', render: (p) => <span className={formCss.pkgNoWrap}>{formatDateDdMmYyyy(p.start_date)}</span> },
    { key: 'end_date', header: 'End Date', width: '12%', render: (p) => <span className={formCss.pkgNoWrap}>{formatDateDdMmYyyy(p.end_date || p.expiry_date)}</span> },
    { key: 'next_due_date', header: 'Next due', width: '12%', render: (p) => <span className={formCss.pkgNoWrap}>{formatDateDdMmYyyy(p.next_due_date)}</span> },
    {
      key: 'status',
      header: 'Status',
      width: '12%',
      render: (p) => {
        const idx = indexByPkg.get(p) ?? -1;
        const st = idx >= 0 ? statusByIndex[idx] : resolvePackageDisplayStatus(p, studentStatus);
        const cls = st === 'ACTIVE' ? formCss.pkgStatusActive : st === 'INACTIVE' ? formCss.pkgStatusInactive : formCss.pkgStatusOther;
        return <span className={`${formCss.pkgStatusPill} ${cls}`}>{st}</span>;
      },
    },
  ];

  const bookingSummary = !loading && sessions.length > 0 ? getCreditBookingSummary(sessions, studentId, balance.remainingClasses) : undefined;

  return (
    <div>
      <PackageBalance balance={balance} bookingSummary={bookingSummary} loading={loading} />

      <div className={formCss.pkgHeaderRow} data-doodle-avoid="true">
        <h4 className={formCss.pkgHeaderTitle}>Class Packages</h4>
        <div className={formCss.pkgHeaderBtns}>
          {onRenew && <Button variant="primary" size="sm" onClick={onRenew}>Renew Package</Button>}
          <Button variant="secondary" size="sm" onClick={() => setIsAdding(!isAdding)}>
            {isAdding ? 'Cancel' : '+ Allocate Package'}
          </Button>
        </div>
      </div>

      {isAdding && (
        <div className={formCss.pkgFormCard}>
          <PackageForm studentId={studentId} onSubmit={handleCreate} onCancel={() => setIsAdding(false)} isLoading={formLoading} />
        </div>
      )}

      {loading && <StudentsTableSkeleton />}
      {!loading && packages.length === 0 && <EmptyState title="No packages allocated" description="Create a package to assign classes to this student." />}
      {!loading && packages.length > 0 && <DataTable fixedLayout minWidth="880px" columns={columns} data={orderedPackages} keyExtractor={(p, idx) => p.package_id || `${p.student_id}_${p.start_date}_${idx}`} />}
      {!loading && orderedPackages.length > 0 && (
        <PackageDatesInlineForm studentId={studentId} pkg={orderedPackages[0]} token={token} onSaved={sharedData?.onRefresh ? sharedData.onRefresh : loadData} />
      )}
    </div>
  );
};
