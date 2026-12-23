import React, { useState, useEffect } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Package, PackageInput, PackageBalanceData } from './packageTypes';
import { fetchPackages, createPackage, fetchPackageBalance } from './packageApi';
import { fetchClasses } from '../classes/classApi';
import { ClassSession } from '../classes/classTypes';
import { getCreditBookingSummary } from './creditBookingSummary';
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
import formCss from '../students/studentForms.module.css';

interface PackageListProps {
  studentId: string; studentStatus?: string; onRenew?: () => void;
  sharedData?: { packages: Package[]; classes: ClassSession[]; loading: boolean; onRefresh?: () => Promise<void> };
}

export function resolvePackageDisplayStatus(
  pkg: Pick<Package, 'status' | 'package_status'>,
  studentStatus?: string
): string {
  const stuStatus = String(studentStatus || '').trim().toUpperCase();
  if (stuStatus === 'INACTIVE' || stuStatus === 'ARCHIVED') {
    return 'INACTIVE';
  }
  return String(pkg.status || pkg.package_status || 'ACTIVE').trim().toUpperCase();
}

export const PackageList: React.FC<PackageListProps> = ({ studentId, studentStatus, onRenew, sharedData }) => {
  const { token } = useAuth();
  const [localPackages, setLocalPackages] = useState<Package[]>([]);
  const [balance, setBalance] = useState<PackageBalanceData | null>(null);
  const [localSessions, setLocalSessions] = useState<ClassSession[]>([]);
  const [localLoading, setLocalLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const packages = sharedData ? sharedData.packages : localPackages;
  const sessions = sharedData ? sharedData.classes : localSessions;
  const loading = sharedData ? sharedData.loading : localLoading;

  const loadData = async () => {
    if (sharedData) { setBalance(await fetchPackageBalance(studentId, token).catch(() => null)); return; }
    setLocalLoading(true);
    try {
      const [pkgs, bal, cls] = await Promise.all([
        fetchPackages(studentId, token), fetchPackageBalance(studentId, token), fetchClasses(studentId, token).catch(() => []),
      ]);
      setLocalPackages(pkgs); setBalance(bal); setLocalSessions(cls);
    } finally { setLocalLoading(false); }
  };

  useEffect(() => { loadData(); }, [studentId, token, Boolean(sharedData)]);

  const handleCreate = async (input: PackageInput) => {
    setFormLoading(true);
    try {
      await createPackage(input, token);
      setIsAdding(false);
      await (sharedData?.onRefresh ? Promise.all([sharedData.onRefresh(), loadData()]) : loadData());
    } finally {
      setFormLoading(false);
    }
  };

  const columns: Column<Package>[] = [
    { key: 'package_name', header: 'Package Name', width: '22%', render: (p) => <span className={formCss.pkgBold}>{p.package_name}</span> },
    {
      key: 'total_classes',
      header: 'Classes',
      headerTitle: 'Total Classes in Plan',
      width: '11%',
      render: (p) => {
        const d = getPackagePlanDetails(p);
        return <span className={formCss.pkgTabular}>{formatClassCount(d.totalClasses)}</span>;
      },
    },
    {
      key: 'per_class',
      header: 'Rate per class',
      width: '15%',
      render: (p) => {
        const d = getPackagePlanDetails(p);
        return <span className={formCss.pkgTabularBold}>{d.ratePerClass > 0 ? formatRateAmount(d.ratePerClass, true, p.currency) : '—'}</span>;
      },
    },
    { key: 'price', header: 'Package Price', width: '14%', render: (p) => <span className={formCss.pkgTabularBold}>{formatCurrency(p.price, true, p.currency)}</span> },
    { key: 'start_date', header: 'Start Date', width: '13%', render: (p) => formatDateDdMmYyyy(p.start_date) },
    { key: 'end_date', header: 'End Date', width: '13%', render: (p) => formatDateDdMmYyyy(p.end_date || p.expiry_date) },
    {
      key: 'status',
      header: 'Status',
      width: '12%',
      render: (p) => {
        const st = resolvePackageDisplayStatus(p, studentStatus);
        const cls = st === 'ACTIVE' ? formCss.pkgStatusActive : st === 'INACTIVE' ? formCss.pkgStatusInactive : formCss.pkgStatusOther;
        return <span className={`${formCss.pkgStatusPill} ${cls}`}>{st}</span>;
      },
    },
  ];

  const bookingSummary = balance && sessions.length > 0 ? getCreditBookingSummary(sessions, studentId, balance.remainingClasses) : undefined;

  return (
    <div>
      {balance && <PackageBalance balance={balance} bookingSummary={bookingSummary} />}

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
      {!loading && packages.length > 0 && <DataTable fixedLayout minWidth="720px" columns={columns} data={packages} keyExtractor={(p) => p.package_id || `${p.student_id}_${p.start_date}`} />}
    </div>
  );
};
