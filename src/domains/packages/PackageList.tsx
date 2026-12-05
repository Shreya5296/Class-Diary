import React, { useState, useEffect } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Package, PackageInput, PackageBalanceData } from './packageTypes';
import { fetchPackages, createPackage, fetchPackageBalance } from './packageApi';
import { PackageBalance } from './PackageBalance';
import { PackageForm } from './PackageForm';
import { DataTable, Column } from '../../components/tables/DataTable';
import { formatCurrency, formatRateAmount } from '../../lib/currencyFormat';
import { formatDateDdMmYyyy } from '../../lib/dateFormat';
import { Button } from '../../components/buttons/Button';
import { StudentsTableSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState } from '../../components/feedback/EmptyState';
import { getPackagePlanDetails } from './packagePlanCalculations';

export interface PackageListProps {
  studentId: string;
  studentStatus?: string;
  onRenew?: () => void;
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

export const PackageList: React.FC<PackageListProps> = ({ studentId, studentStatus, onRenew }) => {
  const { token } = useAuth();
  const [packages, setPackages] = useState<Package[]>([]);
  const [balance, setBalance] = useState<PackageBalanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [formLoading, setFormLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [pkgs, bal] = await Promise.all([
        fetchPackages(studentId, token),
        fetchPackageBalance(studentId, token),
      ]);
      setPackages(pkgs);
      setBalance(bal);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, [studentId, token]);

  const handleCreate = async (input: PackageInput) => {
    setFormLoading(true);
    try {
      await createPackage(input, token);
      setIsAdding(false);
      await loadData();
    } finally {
      setFormLoading(false);
    }
  };

  const columns: Column<Package>[] = [
    { key: 'package_name', header: 'Package Name', width: '20%', render: (p) => <span style={{ fontWeight: 600 }}>{p.package_name}</span> },
    {
      key: 'total_classes',
      header: 'Total Classes in Plan',
      width: '14%',
      render: (p) => {
        const d = getPackagePlanDetails(p);
        return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{d.totalClasses} classes</span>;
      },
    },
    {
      key: 'per_class',
      header: 'Rate per class',
      width: '14%',
      render: (p) => {
        const d = getPackagePlanDetails(p);
        return <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{d.ratePerClass > 0 ? formatRateAmount(d.ratePerClass, true, p.currency) : '—'}</span>;
      },
    },
    { key: 'price', header: 'Package Price', width: '14%', render: (p) => <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{formatCurrency(p.price, true, p.currency)}</span> },
    { key: 'start_date', header: 'Start Date', width: '13%', render: (p) => formatDateDdMmYyyy(p.start_date) },
    { key: 'end_date', header: 'End Date', width: '13%', render: (p) => formatDateDdMmYyyy(p.end_date || p.expiry_date) },
    {
      key: 'status',
      header: 'Status',
      width: '12%',
      render: (p) => {
        const displayStatus = resolvePackageDisplayStatus(p, studentStatus);
        const isActive = displayStatus === 'ACTIVE';
        const isInactive = displayStatus === 'INACTIVE';
        return (
          <span
            style={{
              fontSize: 'var(--font-size-xs)',
              fontWeight: 600,
              padding: '2px 8px',
              borderRadius: 'var(--radius-full)',
              backgroundColor: isActive ? 'var(--color-success-bg)' : isInactive ? 'var(--color-danger-bg)' : 'var(--color-bg-subtle)',
              color: isActive ? 'var(--color-success-text)' : isInactive ? 'var(--color-danger-text)' : 'var(--color-text-muted)',
              border: `1px solid ${isActive ? 'var(--color-success-border)' : isInactive ? 'var(--color-danger-border)' : 'var(--color-border)'}`,
            }}
          >
            {displayStatus}
          </span>
        );
      },
    },
  ];

  return (
    <div>
      {balance && <PackageBalance balance={balance} />}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-4)' }}>
        <h4 style={{ margin: 0, fontSize: 'var(--font-size-base)', fontWeight: 600 }}>Class Packages</h4>
        <div style={{ display: 'flex', gap: '8px' }}>
          {onRenew && (
            <Button variant="primary" size="sm" onClick={onRenew}>
              Renew Package
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setIsAdding(!isAdding)}>
            {isAdding ? 'Cancel' : '+ Allocate Package'}
          </Button>
        </div>
      </div>

      {isAdding && (
        <div style={{ padding: '1.25rem', backgroundColor: 'var(--color-bg-surface)', border: '1px solid var(--color-border-subtle)', borderRadius: 'var(--radius-xl)', marginBottom: 'var(--space-5)', boxShadow: 'var(--shadow-sm)' }}>
          <PackageForm studentId={studentId} onSubmit={handleCreate} onCancel={() => setIsAdding(false)} isLoading={formLoading} />
        </div>
      )}

      {loading && <StudentsTableSkeleton />}
      {!loading && packages.length === 0 && <EmptyState title="No packages allocated" description="Create a package to assign classes to this student." />}
      {!loading && packages.length > 0 && <DataTable fixedLayout columns={columns} data={packages} keyExtractor={(p) => p.package_id || `${p.student_id}_${p.start_date}`} />}
    </div>
  );
};
