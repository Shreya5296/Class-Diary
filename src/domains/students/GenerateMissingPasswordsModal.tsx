import React, { useState } from 'react';
import { GeneratedPasswordItem } from './studentApi';
import { formatDisplayStudentId } from './studentDisplayId';
import { ModalPortal } from '../../components/overlays/ModalPortal';
import { Button } from '../../components/buttons/Button';
import styles from './studentsPage.module.css';

interface GenerateMissingPasswordsModalProps {
  items: GeneratedPasswordItem[];
  onClose: () => void;
}

export const GenerateMissingPasswordsModal: React.FC<GenerateMissingPasswordsModalProps> = ({
  items, onClose,
}) => {
  const [copiedAll, setCopiedAll] = useState(false);

  const handleCopyAll = async () => {
    const text = items
      .map((it) => `${formatDisplayStudentId(it.student_id)}\t${it.student_name}\t${it.password}`)
      .join('\n');
    try {
      await navigator.clipboard?.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2000);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <ModalPortal
      isOpen
      onClose={onClose}
      ariaLabelledBy="gen-missing-pw-title"
      backdropClassName={styles.modalBackdrop}
      panelClassName={styles.modalDialog}
    >
      <div className={styles.modalHeader}>
        <div>
          <h3 id="gen-missing-pw-title" className={styles.modalTitle}>Generated Student Passwords</h3>
          <span className={styles.modalSubtitle}>{items.length} password{items.length === 1 ? '' : 's'} generated</span>
        </div>
        <button type="button" className={styles.modalCloseBtn} onClick={onClose} aria-label="Close dialog">
          ✕
        </button>
      </div>
      <div className={styles.modalBodyFlush} style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        <p style={{ margin: 0, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
          These passwords are shown only once and cannot be shown again. Closing this dialog discards them.
        </p>
        <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
          {items.map((it) => (
            <div
              key={it.student_id}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                gap: 'var(--space-3)', padding: 'var(--space-2) var(--space-3)',
                border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)',
                background: 'var(--color-surface-subtle)', fontSize: 'var(--font-size-xs)',
              }}
            >
              <span>
                <strong>{formatDisplayStudentId(it.student_id)}</strong> · {it.student_name}
              </span>
              <span style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>{it.password}</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-2)' }}>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleCopyAll()}>
            {copiedAll ? 'Copied All' : 'Copy All'}
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </ModalPortal>
  );
};
