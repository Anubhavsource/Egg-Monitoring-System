/*
 * From Uiverse.io by ahmed_8975 - https://uiverse.io/ahmed_8975/tiny-moose-42
 * MIT License, Copyright (c) ahmed_8975 (Ahmed Nadhim)
 */

import React, { useId } from 'react';
import './GlassCheckbox.css';

interface GlassCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export const GlassCheckbox: React.FC<GlassCheckboxProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className = '',
}) => {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <label htmlFor={inputId} className={`em-gl-checkbox ${className}`}>
      <input
        id={inputId}
        className="em-gl-checkbox__input"
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="em-gl-checkbox__box" aria-hidden="true">
        <svg
          className="em-gl-checkbox__check"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
      <span className="flex flex-col">
        <span className="em-gl-checkbox__label">{label}</span>
        {description && (
          <span className="text-sm text-[#5C4C44] dark:text-[#D5C8B8] leading-snug">
            {description}
          </span>
        )}
      </span>
    </label>
  );
};
