import React, { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import { Student } from './studentTypes';
import { StudentSummary } from './StudentSummary';
import { StudentFinancialSummaryCard } from './StudentFinancialSummaryCard';
import { useStudentProfileData } from './useStudentProfileData';
import { Button } from '../../components/buttons/Button';
import { ArrowLeftIcon } from '../../components/icons/ActionIcons';
import { PackageList } from '../packages/PackageList';
import { PaymentList } from '../payments/PaymentList';
import { ClassSchedule } from '../classes/ClassSchedule';
import { GeneratePackageClassesModal } from '../classes/GeneratePackageClassesModal';
import { DeleteStudentModal } from './DeleteStudentModal';
import { PageDoodles } from '../../components/decor/PageDoodles';
import doodleStyles from '../../components/decor/pageDoodles.module.css';
import styles from './studentsPage.module.css';
import ctrlStyles from './studentControls.module.css';

interface StudentProfilePageProps {
  student: Student;
  onBack: () => void;
  onEdit: () => void;
  onRenew?: () => void;
  onSetPassword?: () => void;
  onUpdate?: (updated: Student) => void;
  onDeleteSuccess?: (message: string) => void;
}

type TabType = 'packages' | 'payments' | 'classes';

export const StudentProfilePage: React.FC<StudentProfilePageProps> = ({
  student, onBack, onEdit, onRenew, onSetPassword, onDeleteSuccess,
}) => {
  const { token } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('packages');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [scheduleVersion, setScheduleVersion] = useState(0);
  const profileData = useStudentProfileData(student.student_id, token);

  const tabs: { id: TabType; label: string }[] = [
    { id: 'packages', label: 'Packages & Balances' },
    { id: 'payments', label: 'Payment History' },
    { id: 'classes', label: 'Classes & Attendance' },
  ];

  return (
    <div className={doodleStyles.pageHost}>
      <PageDoodles />
      <div className={`${ctrlStyles.profilePagePad} ${doodleStyles.foreground}`}>
        <div className={styles.profileTopBar} data-doodle-avoid="true">
          <Button variant="outline" size="sm" onClick={onBack}>
            <ArrowLeftIcon size={14} /> Back to Directory
          </Button>
          <div className={styles.profileActions}>
            {onSetPassword && <Button variant="outline" size="sm" onClick={onSetPassword}>Set / Reset Password</Button>}
            {onRenew && <Button variant="secondary" size="sm" onClick={onRenew}>Renew Package</Button>}
            <Button variant="primary" size="sm" onClick={onEdit}>Edit Profile</Button>
          </div>
        </div>

        <StudentSummary student={student} />
        <StudentFinancialSummaryCard studentId={student.student_id} token={token} sharedData={profileData} />

        <div className={styles.profileTabs} data-doodle-avoid="true">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`${styles.profileTab} ${isActive ? styles.profileTabActive : ''}`.trim()}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div>
        {activeTab === 'packages' && (
          <PackageList
            studentId={student.student_id}
            studentStatus={student.status}
            onRenew={onRenew}
            sharedData={{ packages: profileData.packages, classes: profileData.classes, loading: profileData.loading, onRefresh: profileData.reload }}
          />
        )}
        {activeTab === 'payments' && <PaymentList studentId={student.student_id} sharedData={{ payments: profileData.payments, loading: profileData.loading }} />}
        {activeTab === 'classes' && (
          <ClassSchedule
            key={scheduleVersion}
            studentId={student.student_id}
            hideStudentColumn
            sharedData={{ classes: profileData.classes, packages: profileData.packages, students: [student], loading: profileData.loading, onRefresh: profileData.reload }}
            toolbarRight={
              <div className={styles.genHelperWrap}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowGenerateModal(true)}
                  title="Creates scheduled class sessions from this student's package schedule without duplicating existing classes"
                >
                  Generate classes
                </Button>
                <span className={styles.genHelperText}>Adds missing sessions from the package schedule</span>
              </div>
            }
          />
        )}
      </div>

      <GeneratePackageClassesModal
        isOpen={showGenerateModal}
        studentId={student.student_id}
        studentName={student.student_name || student.full_name}
        token={token}
        onClose={() => setShowGenerateModal(false)}
        onGenerated={() => { void profileData.reload(); setScheduleVersion((v) => v + 1); }}
      />

      <div className={styles.profileDangerZone} data-doodle-avoid="true">
        <Button variant="danger" size="sm" onClick={() => setShowDeleteModal(true)}>
          Delete Student
        </Button>
      </div>

      <DeleteStudentModal
        isOpen={showDeleteModal}
        student={student}
        token={token}
        onClose={() => setShowDeleteModal(false)}
        onSuccess={(msg) => {
          setShowDeleteModal(false);
          if (onDeleteSuccess) onDeleteSuccess(msg);
          else onBack();
        }}
      />
      </div>
    </div>
  );
};
