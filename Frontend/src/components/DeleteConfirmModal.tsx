import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { type MealItem } from '../context/AppContext';
import { Icon } from '../ui';

interface DeleteConfirmModalProps {
  meal: MealItem | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (id: string) => Promise<boolean | void>;
}

/**
 * In-app bottom sheet for meal delete confirmation (never a browser dialog).
 */
export function DeleteConfirmModal({ meal, isOpen, onClose, onConfirm }: DeleteConfirmModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  if (!isOpen || !meal) return null;

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await onConfirm(meal.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  const sheet = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-meal-sheet-title"
      className="meal-sheet-backdrop"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(27, 35, 64, 0.48)',
        backdropFilter: 'blur(4px)',
        WebkitBackdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
      }}
    >
      <div
        className="meal-sheet-panel"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          backgroundColor: 'rgba(255, 255, 255, 0.97)',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTop: '1px solid var(--scan-glass-border)',
          paddingTop: 12,
          paddingLeft: 20,
          paddingRight: 20,
          paddingBottom: 'calc(24px + env(safe-area-inset-bottom, 0px))',
          boxShadow: '0 -14px 40px rgba(27, 35, 64, 0.18)',
          boxSizing: 'border-box',
        }}
      >
        {/* Drag handle */}
        <div
          aria-hidden="true"
          style={{
            width: 40,
            height: 4,
            borderRadius: 999,
            backgroundColor: 'rgba(27, 35, 64, 0.16)',
            margin: '0 auto 16px',
          }}
        />

        {/* Icon + Message */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 18,
              background: 'linear-gradient(145deg, var(--scan-fats-start), var(--scan-fats-end))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 12,
            }}
          >
            <Icon name="trash" size={24} color="#B42318" />
          </div>

          <div
            id="delete-meal-sheet-title"
            style={{
              fontSize: 18,
              fontWeight: 800,
              color: 'var(--scan-navy)',
            }}
          >
            Delete meal entry?
          </div>

          <div
            style={{
              marginTop: 6,
              fontSize: 13,
              lineHeight: 1.5,
              color: 'var(--scan-muted)',
              maxWidth: '100%',
              overflowWrap: 'anywhere',
              wordBreak: 'break-word',
            }}
          >
            Remove{' '}
            <strong style={{ color: 'var(--scan-navy)' }}>"{meal.name}"</strong> ({Math.round(Number(meal.kcal) || 0)}{' '}
            kcal) from today&apos;s log?
          </div>

          <div style={{ marginTop: 4, fontSize: 11, color: 'var(--scan-muted)' }}>
            Your daily calories and macro totals will update right away.
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            style={{
              flex: 1,
              height: 48,
              borderRadius: 16,
              border: '1px solid rgba(27, 35, 64, 0.12)',
              backgroundColor: 'var(--scan-bg-top)',
              color: 'var(--scan-navy)',
              fontSize: 14,
              fontWeight: 700,
              cursor: isDeleting ? 'default' : 'pointer',
            }}
          >
            Keep entry
          </button>

          <button
            type="button"
            disabled={isDeleting}
            onClick={() => void handleDelete()}
            style={{
              flex: 1,
              height: 48,
              borderRadius: 16,
              border: 'none',
              background: 'linear-gradient(135deg, #EF4444, #B42318)',
              color: '#FFFFFF',
              fontSize: 14,
              fontWeight: 800,
              cursor: isDeleting ? 'default' : 'pointer',
              opacity: isDeleting ? 0.72 : 1,
              boxShadow: '0 8px 20px rgba(180, 35, 24, 0.28)',
            }}
          >
            {isDeleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
}
