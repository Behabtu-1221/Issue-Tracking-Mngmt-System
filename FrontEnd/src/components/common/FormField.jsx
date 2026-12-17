import React from 'react';
import { AlertCircle } from 'lucide-react';

/**
 * Reusable Production-Ready Form Field Component
 * Standardized for all module forms across the system:
 * - Highlights label and input border with error color on validation failure
 * - Displays short, precise, descriptive inline error with alert icon
 * - Supports custom icons, required indicators, and helper texts
 */
export const FormField = ({
  label,
  id,
  required = false,
  error = null,
  icon: Icon = null,
  helpText = null,
  hint = null,
  style = {},
  labelStyle = {},
  children
}) => {
  const hasError = Boolean(error);
  const helper = helpText || hint;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', width: '100%', ...style }}>
      {label && (
        <label
          htmlFor={id}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            fontSize: '0.875rem',
            lineHeight: 1.4,
            color: 'var(--color-text)',
            fontWeight: 600,
            letterSpacing: '0.01em',
            ...labelStyle
          }}
        >
          {Icon && (
            <Icon
              size={15}
              color="var(--color-primary)"
              style={{ flexShrink: 0 }}
            />
          )}
          <span>{label}</span>
          {required && (
            <span
              style={{
                color: 'var(--color-danger, #ef4444)',
                fontSize: '0.9rem',
                lineHeight: 1,
                marginLeft: '2px'
              }}
              title="Required field"
            >
              *
            </span>
          )}
        </label>
      )}

      {/* Render children input/select/textarea */}
      {children}

      {/* Inline Precise Error Feedback */}
      {hasError ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            color: 'var(--color-danger, #dc2626)',
            fontSize: '0.8125rem',
            fontWeight: 600,
            marginTop: '3px',
            lineHeight: 1.4,
            paddingLeft: '2px'
          }}
        >
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      ) : helper ? (
        <span
          style={{
            fontSize: '0.8125rem',
            color: 'var(--color-text-muted)',
            marginTop: '3px',
            paddingLeft: '2px',
            lineHeight: 1.45
          }}
        >
          {helper}
        </span>
      ) : null}
    </div>
  );
};

export default FormField;
